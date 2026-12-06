"""Operator-triggered Cloud API template sends to one opted-in rehearsal contact."""
import math
import os
import re
from dataclasses import dataclass
from typing import Literal

import httpx
from fastapi import Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, UUID4, field_validator

from taxsetu_engine import gst, recon

from . import login, whatsapp_routes

PATH = "/api/v1/whatsapp/supplier-reminders"
COOLDOWN_HOURS = 48


class ReminderIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID4
    supplier_gstin: str = Field(pattern=r"^[0-9A-Z]{15}$")
    invoice_no: str = Field(pattern=r"^[A-Za-z0-9/-]{1,64}$")
    period: str = Field(pattern=r"^(0[1-9]|1[0-2])[0-9]{4}$")
    status: Literal["MISSING_2B", "MISMATCH"]

    @field_validator("invoice_no")
    @classmethod
    def valid_invoice(cls, invoice):
        if not recon.norm_inv(invoice):
            raise ValueError("invoice number must contain a letter or digit")
        return invoice


def _reserve(pg, tenant, key, request_id):
    with pg.tx(tenant) as conn:
        # A separate lock namespace from WhatsApp intake and the audit chain.
        conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s), 2)", (tenant,))
        row = conn.execute(
            """
            SELECT attempt_ids, last_outcome, extract(epoch FROM clock_timestamp() - last_attempt_at)
              FROM whatsapp_supplier_reminders
             WHERE tenant_id=%s AND supplier_gstin=%s AND invoice_key=%s AND return_period=%s
            """,
            (tenant, *key),
        ).fetchone()
        attempts, outcome, elapsed = row if row else ([], None, None)
        if request_id in attempts:
            return {"status": outcome if request_id == attempts[-1] else "ALREADY_PROCESSED", "replayed": True}
        verdict = recon.can_nudge(len(attempts), float(elapsed) / 3600 if elapsed is not None else None,
                                  cooldown_h=COOLDOWN_HOURS)
        if verdict == "ESCALATE_CA":
            raise HTTPException(409, "The three-attempt limit is reached. Follow up outside this tool.")
        if verdict == "WAIT":
            retry = max(1, math.ceil(COOLDOWN_HOURS * 3600 - float(elapsed)))
            raise HTTPException(429, "Wait 48 hours between attempts.", headers={"Retry-After": str(retry)})
        conn.execute(
            """
            INSERT INTO whatsapp_supplier_reminders
                   (tenant_id, supplier_gstin, invoice_key, return_period, attempt_ids, last_attempt_at, last_outcome)
            VALUES (%s, %s, %s, %s, %s, clock_timestamp(), 'PENDING')
            ON CONFLICT (tenant_id, supplier_gstin, invoice_key, return_period) DO UPDATE
            SET attempt_ids=EXCLUDED.attempt_ids, last_attempt_at=EXCLUDED.last_attempt_at, last_outcome='PENDING'
            """,
            (tenant, *key, [*attempts, request_id]),
        )
    return None


def _template(name, body):
    issue = {
        "MISSING_2B": "does not appear in our GSTR-2B",
        "MISMATCH": "appears in GSTR-2B with details that differ from our records",
    }[body.status]
    return {"type": "template", "template": {
        "name": name,
        "language": {"code": "en_US"},
        "components": [{"type": "body", "parameters": [
            {"type": "text", "text": value} for value in (body.invoice_no, body.period, issue)
        ]}],
    }}


@dataclass(frozen=True)
class Rehearsal:
    graph: whatsapp_routes.Config
    phone: str
    gstin: str
    template: str


def _rehearsal(tenant, pg):
    if os.environ.get("TAXSETU_WA_LIVE") != "1" or os.environ.get("TAXSETU_WA_SUPPLIER_LIVE") != "1":
        raise HTTPException(503, "Live supplier reminders are switched off")
    if tenant == login.DEMO_TENANT:
        raise HTTPException(403, "Supplier reminders are restricted to the private rehearsal tenant")
    graph = whatsapp_routes.Config.from_env()
    if tenant != graph.tenant:
        raise HTTPException(403, "Supplier reminders are restricted to the private rehearsal tenant")
    phone = os.environ.get("TAXSETU_WA_SUPPLIER_PHONE", "")
    supplier = os.environ.get("TAXSETU_WA_SUPPLIER_GSTIN", "")
    template = os.environ.get("TAXSETU_WA_SUPPLIER_TEMPLATE", "")
    if not (pg and gst.is_valid_gstin(supplier) and re.fullmatch(r"[1-9][0-9]{6,14}", phone)
            and re.fullmatch(r"[a-z0-9_]{1,512}", template)):
        raise HTTPException(503, "The approved supplier test contact or template is not configured")
    return Rehearsal(graph, phone, supplier, template)


def mount(app, need, pg):
    authorized = need("OWNER", "CA")

    @app.get(PATH, tags=["whatsapp"])
    def rehearsal_status(response: Response, claims: dict = Depends(authorized)):
        response.headers["Cache-Control"] = "no-store"
        try:
            rehearsal = _rehearsal(claims["tenant_id"], pg)
        except HTTPException as exc:
            if exc.status_code not in (403, 503):
                raise
            return {"enabled": False}
        return {"supplier_gstin": rehearsal.gstin, "phone_last4": rehearsal.phone[-4:]}

    @app.post(PATH, tags=["whatsapp"])
    def send_reminder(body: ReminderIn, claims: dict = Depends(authorized)):
        tenant = claims["tenant_id"]
        rehearsal = _rehearsal(tenant, pg)
        if body.supplier_gstin != rehearsal.gstin:
            raise HTTPException(403, "This supplier is not configured for the rehearsal")

        from psycopg.errors import UndefinedTable

        key = (rehearsal.gstin, recon.norm_inv(body.invoice_no), body.period)
        try:
            replay = _reserve(pg, tenant, key, body.request_id)
        except UndefinedTable:
            raise HTTPException(503, "Apply the supplier reminder storage migration before enabling sends") from None
        if replay is not None:
            return replay

        # Commit first: a timeout or process death can leave delivery uncertain. Never retry this attempt.
        outcome = "UNKNOWN"
        try:
            with httpx.Client(timeout=10, follow_redirects=False) as client:
                whatsapp_routes.Graph(rehearsal.graph, client).send(_template(rehearsal.template, body), recipient=rehearsal.phone)
            outcome = "ACCEPTED"
        except httpx.HTTPStatusError as exc:
            if 400 <= exc.response.status_code < 500:
                outcome = "REJECTED"
        except httpx.RequestError:
            pass
        with pg.tx(tenant) as conn:
            conn.execute(
                """
                UPDATE whatsapp_supplier_reminders SET last_outcome=%s
                 WHERE tenant_id=%s AND supplier_gstin=%s AND invoice_key=%s AND return_period=%s
                   AND attempt_ids[cardinality(attempt_ids)]=%s
                """,
                (outcome, tenant, *key, body.request_id),
            )
        return {"status": outcome, "replayed": False}
