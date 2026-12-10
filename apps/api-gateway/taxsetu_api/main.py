"""FastAPI edge: REST + WhatsApp webhook over the deterministic engine and the HITL gate (report s3.4)."""
import hmac
import os
import uuid
from collections import Counter
from dataclasses import asdict
from datetime import date, datetime
from decimal import Decimal

from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exception_handlers import http_exception_handler, request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, Field
from taxsetu_engine import ewb, gst, itr, recon, refund
from taxsetu_engine.money import r2

from fastapi import encoders

from . import assistant, auth, books_routes, books_store, demo, gsp_live, login, store, tally_routes, tally_store, users, workspace_routes, workspace_store
from .hitl import HitlGate
from .portal import PortalError
from .request_budget import RequestBudget
from .security_headers import SecurityHeadersMiddleware

# FastAPI encodes Decimal as a JSON float/int by default (180.00 -> 180.0), which breaks exact-money guarantees.
# Emit every Decimal as a plain-decimal string instead.
encoders.ENCODERS_BY_TYPE[Decimal] = lambda x: format(x, "f")
encoders.encoders_by_class_tuples = encoders.generate_encoders_by_class_tuples(encoders.ENCODERS_BY_TYPE)

RECON_PATH = "/api/v1/gst/{gstin}/reconcile-2b"


def _side(diff) -> str:
    """Which way an amount differs, from the buyer's point of view (purchase register minus GSTR-2B)."""
    return "your register is lower" if diff < 0 else "your register is higher"


def _recon_reason(status: str, invoice: recon.Inv, matched: recon.Inv | None) -> str:
    if matched is None:
        return "Not found in GSTR-2B for this supplier"
    if status == "EXACT":
        return "Matches GSTR-2B"
    if status == "FUZZY":
        distance = recon.levenshtein(recon.norm_inv(invoice.inv_no), recon.norm_inv(matched.inv_no))
        return f"Invoice number differs slightly ({distance} character{'' if distance == 1 else 's'}) but GSTIN and amounts match"

    taxable_differs = r2(invoice.taxable) != r2(matched.taxable)
    tax_differs = r2(invoice.tax) != r2(matched.tax)
    if taxable_differs and tax_differs:
        return "Taxable value and tax differ"
    if taxable_differs:
        return f"Taxable value differs by ₹{abs(r2(invoice.taxable - matched.taxable)):.2f} ({_side(invoice.taxable - matched.taxable)})"
    if tax_differs:
        return f"Tax differs by ₹{abs(r2(invoice.tax - matched.tax)):.2f} ({_side(invoice.tax - matched.tax)})"
    return "Place of supply differs"


def create_app(secret: bytes | None = None, wa_secret: bytes | None = None, gsp=None) -> FastAPI:
    secret = secret or os.environ.get("HITL_SIGNING_SECRET", "dev-only-change-me").encode()
    wa_secret = wa_secret or os.environ.get("WHATSAPP_APP_SECRET", "").strip().encode()  # a pasted newline breaks every signature
    drafts, audit = store.from_env()      # Postgres (RLS) when DATABASE_URL_APP is set, else in-memory
    if drafts is not None and secret == b"dev-only-change-me":
        raise RuntimeError("refusing to run on Postgres with the default HITL_SIGNING_SECRET: tokens would be forgeable")
    if gsp is None and (cfg := gsp_live.GspConfig.from_env()) is not None:
        gsp = gsp_live.GspSessions(cfg, store=gsp_live.PgSessionStore(drafts.pg, secret) if drafts is not None else None)                       # live GST portal access only when the GSP credentials are configured
    gate = HitlGate(secret, audit=audit, drafts=drafts, portal=gsp_live.LivePortalProvider(secret, gsp) if gsp else None)
    user_store = users.MemoryUsers(gate.audit) if drafts is None else users.PgUsers(drafts.pg, gate.audit)
    memory_tenants = {login.DEMO_TENANT}
    request_budget = RequestBudget(drafts.pg if drafts is not None else None)
    app = FastAPI(title="Kosh AI API", version="0.1.0")
    app.add_middleware(SecurityHeadersMiddleware)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        if getattr(request.scope.get("route"), "path", None) == RECON_PATH:
            return JSONResponse({"detail": "Invalid reconciliation request. Use at most 5,000 records per list, "
                                           "64 characters per invoice number, and 15 characters per GSTIN."},
                                status_code=422)
        if request.url.path.rstrip("/") in ("/api/v1/auth/login", "/api/v1/auth/users", assistant.ASK_PATH):
            # Validation errors may include submitted text, even for a whole-body error.
            return JSONResponse({"detail": [{k: error[k] for k in ("loc", "msg", "type")} for error in exc.errors()]},
                                status_code=422)
        return await request_validation_exception_handler(request, exc)

    @app.exception_handler(400)
    async def bad_request(request, exc):
        if request.url.path.rstrip("/") == assistant.ASK_PATH:
            return JSONResponse({"detail": [{"loc": ["body"], "msg": "Invalid request body", "type": "value_error"}]},
                                status_code=422)
        return await http_exception_handler(request, exc)

    if drafts is not None:
        from psycopg.errors import ForeignKeyViolation

        @app.exception_handler(ForeignKeyViolation)
        async def unknown_tenant(_request, _exc):      # every tenant-owned table references tenants(tenant_id)
            return JSONResponse({"detail": "this account is not set up yet: ask your administrator to add the tenant"}, status_code=404)
    app.state.gate = gate

    def who(authorization: str = Header(default="")) -> dict:
        try:
            claims = auth.decode(authorization.removeprefix("Bearer ").strip(), secret)
        except ValueError:
            raise HTTPException(401, "invalid or missing token")
        if login.pilot_enabled() and str(claims["tenant_id"]).lower() == login.DEMO_TENANT:
            raise HTTPException(403, "The shared demo tenant is disabled in the pilot")
        return claims

    def need(*roles):
        def dep(c: dict = Depends(who)) -> dict:
            if c["role"] not in roles:
                raise HTTPException(403, f"role {c['role']} not permitted")
            return c
        return dep

    @app.get("/", response_class=HTMLResponse, include_in_schema=False)
    def landing():
        return (Path(__file__).parent / "landing.html").read_text(encoding="utf-8")

    @app.get("/api/v1/demo/storyline", tags=["sandbox"])
    def demo_storyline():
        """Runs all five agents + the OTP gate on fake data in one stateless request (fresh in-memory gate per call)."""
        return demo.storyline()

    class DevTokenIn(BaseModel):
        tenant_id: str = Field(pattern=r"^[0-9a-fA-F-]{36}$")
        role: str = Field(default="OWNER", pattern="^(OWNER|CA|CLERK|EMPLOYEE)$")

    def admin_only(x_admin_key: str) -> None:
        key = os.environ.get("TAXSETU_ADMIN_KEY", "")
        if len(key) < 24 or not hmac.compare_digest(x_admin_key.encode(), key.encode()):
            raise HTTPException(401, "admin key required")

    def tenant_exists(tenant_id: str) -> bool:
        if drafts is None:
            return tenant_id in memory_tenants
        with drafts.pg.tx(tenant_id) as c:
            return c.execute("SELECT 1 FROM tenants WHERE tenant_id = %s", (tenant_id,)).fetchone() is not None

    @app.post("/api/v1/auth/dev-token", tags=["auth"])
    def dev_token(b: DevTokenIn, x_admin_key: str = Header(default="")):
        """Admin-key token for development. Disabled when the key is unset."""
        admin_only(x_admin_key)
        if drafts is not None and not tenant_exists(b.tenant_id):
            raise HTTPException(404, "unknown tenant: create it first with POST /api/v1/auth/tenants")
        return {"token": auth.encode({"tenant_id": b.tenant_id, "role": b.role}, secret, ttl_s=12 * 3600), "expires_in_s": 12 * 3600}

    login.mount(app, secret=secret, tenant_exists=tenant_exists, user_store=user_store)

    @app.post("/api/v1/auth/users", status_code=201, tags=["auth"])
    def create_user(b: users.UserIn, x_admin_key: str = Header(default="")):
        admin_only(x_admin_key)
        tid = str(b.tenant_id)
        if not tenant_exists(tid):
            raise HTTPException(404, "unknown tenant: create it first with POST /api/v1/auth/tenants")
        user_id = user_store.create(tid, b.username, b.display_name, b.role, users.hash_password(b.password.get_secret_value()))
        if user_id is None:
            raise HTTPException(409, "username already exists")
        return {"user_id": user_id, "tenant_id": tid, "username": b.username, "display_name": b.display_name, "role": b.role}

    class TenantIn(BaseModel):
        legal_name: str = Field(min_length=2, max_length=120)
        entity_type: str = Field(default="PROPRIETORSHIP", pattern="^(PROPRIETORSHIP|PARTNERSHIP|LLP|PVT_LTD|OPC)$")

    @app.post("/api/v1/auth/tenants", tags=["auth"])
    def create_tenant(b: TenantIn, x_admin_key: str = Header(default="")):
        """Onboarding stopgap: admin-key-only, audited. Replaces hand-written SQL."""
        admin_only(x_admin_key)
        tid = str(uuid.uuid4())
        if drafts is not None:
            with drafts.pg.tx(tid) as c:      # RLS WITH CHECK: the row is only insertable for the tenant id set on this transaction
                c.execute("INSERT INTO tenants (tenant_id, legal_name, entity_type) VALUES (%s, %s, %s)", (tid, b.legal_name.strip(), b.entity_type))
        gate.audit.append(tid, "ADMIN", "TENANT_CREATED", legal_name=b.legal_name.strip(), entity_type=b.entity_type)
        if drafts is None:
            memory_tenants.add(tid)
        return {"tenant_id": tid, "legal_name": b.legal_name.strip(), "entity_type": b.entity_type}

    @app.get("/health")
    def health():
        if drafts is None:
            return {"ok": True, "store": "memory", "audit_chain_valid": gate.audit.verify()}
        try:      # Postgres chains are per tenant (verified via /api/v1/audit); here prove we connect as the RLS-bound role, not a bypass role
            with drafts.pg.tx("00000000-0000-0000-0000-000000000000") as c:
                user, bypass = c.execute("SELECT current_user, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user)").fetchone()
        except Exception as e:      # class name only: connection errors can carry the DSN
            return {"ok": False, "store": "postgres", "error": type(e).__name__}
        return {"ok": not bypass, "store": "postgres", "db_role": user, "bypass_rls": bypass}

    # ---- GSTR-2B reconciliation --------------------------------------------------------------------------------
    class InvIn(BaseModel):
        gstin: str = Field(max_length=15)
        inv_no: str = Field(max_length=64)
        taxable: Decimal
        tax: Decimal
        pos: str = ""

    class ReconIn(BaseModel):
        return_period: str
        purchases: list[InvIn] = Field(max_length=5000)
        gstr2b: list[InvIn] = Field(max_length=5000)

    @app.post(RECON_PATH)
    def reconcile(gstin: str, body: ReconIn, c: dict = Depends(need("OWNER", "CA"))):
        if not gst.is_valid_gstin(gstin):
            raise HTTPException(422, "invalid GSTIN checksum")
        mk = lambda x: recon.Inv(x.gstin, x.inv_no, x.taxable, x.tax, x.pos)
        out = recon.reconcile([mk(p) for p in body.purchases], [mk(g) for g in body.gstr2b])
        rows = []
        for row in out["rows"]:
            invoice, status, matched = row["invoice"], row["status"], row["matched"]
            rows.append({"inv_no": invoice.inv_no, "gstin": invoice.gstin, "status": status,
                         "matched": {"inv_no": matched.inv_no, "taxable": matched.taxable,
                                     "tax": matched.tax, "pos": matched.pos} if matched is not None else None,
                         "reason": _recon_reason(status, invoice, matched)})
        unmatched_2b = [asdict(invoice) for invoice in out["unmatched_2b"]]
        statuses = Counter(row["status"] for row in rows)
        counts = {"purchases": len(body.purchases), "gstr2b": len(body.gstr2b), "exact": statuses["EXACT"],
                  "fuzzy": statuses["FUZZY"], "mismatch": statuses["MISMATCH"], "missing_2b": statuses["MISSING_2B"],
                  "unmatched_2b": len(unmatched_2b)}
        gate.audit.append(c["tenant_id"], c["role"], "RECON_COMPLETED", period=body.return_period, counts=counts)
        return {"rows": rows, "eligible_itc": out["eligible_itc"], "deferred_itc": out["deferred_itc"],
                "to_chase": [i.inv_no for i in out["chase"]], "unmatched_2b": unmatched_2b, "counts": counts}

    # ---- e-Way Bill: generate (staged, 1-tap) or defend MOV-07 -------------------------------------------------
    class EwbIn(BaseModel):
        mode: str = Field(pattern="^(GENERATE_EWB|DEFEND_MOV07)$")
        gstin: str
        vehicle_no: str
        consignment_value: Decimal = Decimal(0)
        distance_km: Decimal = Decimal(0)
        interstate: bool = True
        defect: str = "OTHER"
        declared_vehicle: str = ""
        actual_vehicle: str = ""
        valid_invoice_on_file: bool = False
        tax_payable: Decimal = Decimal(0)

    @app.post("/api/v1/ewb/generate-or-defend")
    def ewb_route(b: EwbIn, c: dict = Depends(need("OWNER", "CLERK", "DRIVER"))):
        if b.mode == "GENERATE_EWB":
            if not gst.is_valid_gstin(b.gstin):
                raise HTTPException(422, "invalid GSTIN checksum")
            if not ewb.ewb_required(b.consignment_value, b.interstate):
                return {"required": False}
            valid = ewb.ewb_valid_until(datetime.now(), b.distance_km)
            d = gate.agent_tools.stage(c["tenant_id"], "EWB", {"gstin": b.gstin, "vehicle_no": b.vehicle_no,
                                                              "distance_km": str(b.distance_km), "valid_until": valid.isoformat()})
            return {"required": True, "valid_until": valid.isoformat(), "alert_at": ewb.expiry_alert_time(valid).isoformat(), **d}
        v = ewb.classify_mov07(b.defect, b.valid_invoice_on_file, b.tax_payable,
                               declared=b.declared_vehicle, actual=b.actual_vehicle)
        letter = (f"Reply to MOV-07: defect '{b.defect}'. Valid tax invoice on file; tax fully paid. "
                  + ("Relief sought under CBIC Circular No. 64/38/2018-GST: penalty limited to Rs 1,000 under Section 125."
                     if v.circular_64_38_applies else "Circular 64/38/2018-GST is NOT cited: " + v.reason + "."))
        return {"circular_64_38_applies": v.circular_64_38_applies, "penalty": v.penalty, "basis": v.basis,
                "reason": v.reason, "draft_reply": letter}

    # ---- ITR compute-and-stage -----------------------------------------------------------------------------------
    class ItrIn(BaseModel):
        assessment_year: str = "2026-27"
        entity: str = "INDIVIDUAL"
        digital_turnover: Decimal = Decimal(0)
        cash_turnover: Decimal = Decimal(0)
        other_income: Decimal = Decimal(0)
        stcg_111a: Decimal = Decimal(0)
        ltcg_112a: Decimal = Decimal(0)
        director: bool = False

    @app.post("/api/v1/itr/{pan}/compute-and-stage")
    def itr_route(pan: str, b: ItrIn, c: dict = Depends(need("OWNER", "CA", "EMPLOYEE"))):
        if not gst.is_valid_pan(pan):
            raise HTTPException(422, "invalid PAN")
        pres = itr.presumptive_44ad(b.digital_turnover, b.cash_turnover) if (b.digital_turnover + b.cash_turnover) else None
        biz_income = pres.income if pres and pres.eligible else Decimal(0)
        total = biz_income + b.other_income + b.stcg_111a + b.ltcg_112a
        form, why = itr.route_itr(itr.Taxpayer(
            entity=b.entity, total_income=total, business_income=pres is not None, presumptive=bool(pres and pres.eligible),
            stcg_111a=b.stcg_111a, ltcg_112a=b.ltcg_112a, director=b.director))
        regimes = itr.compare_regimes(total, salaried=False)
        d = gate.agent_tools.stage(c["tenant_id"], "ITR", {"pan": pan, "assessment_year": b.assessment_year, "form": form,
                                                           "total_income": str(total), "regime": regimes["best"],
                                                           "tax": str(regimes[regimes["best"].lower() + "_tax"])})
        return {"form": form, "reasons": why, "presumptive": pres and {"income": pres.income, "eligible": pres.eligible,
                "cash_ratio_pct": pres.cash_ratio_pct, "reason": pres.reason}, "regimes": regimes, **d}

    @app.get("/api/v1/refund-pathway")
    def refund_route(ay_start_year: int, return_filed: bool = False, today: date | None = None,
                     _: dict = Depends(need("OWNER", "CA", "EMPLOYEE"))):
        a = refund.pick_refund_pathway(ay_start_year, today or date.today(), return_filed=return_filed)
        return {"pathway": a.pathway, "itr_u_allowed": a.itr_u_allowed, "deadline": a.deadline, "notes": a.notes}

    # ---- HITL (human only) ---------------------------------------------------------------------------------------
    class AuthIn(BaseModel):
        draft_id: str
        payload_sha256: str
        verification_mode: str = Field(default="EVC_OTP", pattern="^(EVC_OTP|AADHAAR_OTP|CLASS3_DSC)$")
        otp_or_signature: str

    @app.post("/api/v1/hitl/request-otp/{draft_id}")
    def request_otp(draft_id: str, c: dict = Depends(need("OWNER", "EMPLOYEE", "CA"))):
        try:
            otp = gate.request_otp(c["tenant_id"], draft_id)
        except PortalError as e:
            raise HTTPException(404, str(e))
        if hook := os.environ.get("TAXSETU_OTP_WEBHOOK_URL"):     # deliver to the owner's phone through the operator's SMS/WhatsApp gateway; never echo
            try:
                gsp_live.send_otp(hook, os.environ.get("TAXSETU_OTP_WEBHOOK_TOKEN", ""), c["tenant_id"], draft_id, otp)
            except PortalError as e:
                raise HTTPException(502, str(e))
            return {"sent": True}
        if gsp is not None:
            raise HTTPException(503, "live filing is on but no OTP delivery is configured (TAXSETU_OTP_WEBHOOK_URL)")
        return {"sent": True, "mock_otp": otp}   # mock/demo mode only: no live portal and no delivery channel configured

    @app.post("/api/v1/hitl/authorize-filing")
    def authorize(b: AuthIn, c: dict = Depends(need("OWNER", "EMPLOYEE"))):    # CA cannot self-sign for the client
        try:
            return gate.authorize(c["tenant_id"], b.draft_id, b.payload_sha256, b.otp_or_signature, c["role"], b.verification_mode)
        except PortalError as e:
            raise HTTPException(409, str(e))

    class GspLoginIn(BaseModel):
        gstin: str
        username: str = Field(min_length=1, max_length=60)

    class GspOtpIn(GspLoginIn):
        otp: str = Field(min_length=4, max_length=8)

    @app.get("/api/v1/gsp/status")
    def gsp_status(c: dict = Depends(need("OWNER", "CA", "EMPLOYEE"))):
        return {"live": gsp is not None, "kinds": list(gsp_live.LIVE_KINDS) if gsp else [],
                "note": "Live GST portal access is switched on: returns are SAVED as drafts at the portal and the taxpayer files with EVC/DSC." if gsp
                else "Live GST portal access is off (no GSP credentials on this server); filing is simulated."}

    @app.post("/api/v1/gsp/otp")
    def gsp_otp(b: GspLoginIn, c: dict = Depends(need("OWNER", "CA"))):
        """Ask the GST portal to text the taxpayer's registered mobile an OTP. The OTP never passes through this server until the taxpayer types it in."""
        if gsp is None:
            raise HTTPException(503, "Live GST portal access is not configured on this server")
        try:
            gsp.start(c["tenant_id"], b.gstin, b.username)
        except PortalError as e:
            raise HTTPException(502, str(e))
        return {"sent": True}

    @app.post("/api/v1/gsp/session")
    def gsp_session(b: GspOtpIn, c: dict = Depends(need("OWNER", "CA"))):
        if gsp is None:
            raise HTTPException(503, "Live GST portal access is not configured on this server")
        s = gsp.get(c["tenant_id"], b.gstin)
        if s is None or s.username != b.username:
            raise HTTPException(409, "request an OTP for this GSTIN first")
        try:
            s.verify_otp(b.otp)
        except PortalError as e:
            raise HTTPException(409, str(e))
        return {"active": s.active}

    from . import supplier_reminders, whatsapp_routes
    tally = tally_store.MemoryTally() if drafts is None else tally_store.PgTally(drafts.pg)
    tally_routes.mount(app, secret=secret, gate=gate, who=who, need=need, tally=tally, budget=request_budget)
    whatsapp_routes.mount(app, wa_secret, tally, request_budget)
    supplier_reminders.mount(app, need, drafts.pg if drafts is not None else None)
    books_routes.mount(app, gate=gate, need=need, books=books_store.MemoryBooks() if drafts is None else books_store.PgBooks(drafts.pg))
    workspace_routes.mount(app, need=need, workspace=workspace_store.MemoryWorkspace(gate.audit) if drafts is None else workspace_store.PgWorkspace(drafts.pg, gate.audit))
    assistant.mount(app, need, budget=request_budget)

    @app.get("/api/v1/audit")
    def audit_log(c: dict = Depends(need("OWNER", "CA"))):
        result = gate.audit.verification(c["tenant_id"], include_events=True)
        result["events"] = [{**event, "sequence": i} for i, event in enumerate(result["events"], 1)]
        return result

    @app.get("/api/v1/audit/verify")
    def audit_verify(c: dict = Depends(need("OWNER", "CA"))):
        return gate.audit.verification(c["tenant_id"])

    return app


app = create_app()
