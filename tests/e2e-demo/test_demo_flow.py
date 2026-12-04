"""End-to-end: the report's 5-minute demo storyline through the real HTTP API (mock portal)."""
import hashlib
import hmac
import json

import pytest
from fastapi.testclient import TestClient
from taxsetu_api import auth
from taxsetu_api.main import create_app
from taxsetu_engine import gst

SECRET, WA = b"s3cret", b"wa-secret"
G1 = "29ABCDE1234F1Z" + gst.gstin_check_char("29ABCDE1234F1Z")
G2 = "33AAACT2727Q1Z" + gst.gstin_check_char("33AAACT2727Q1Z")


@pytest.fixture
def client():
    return TestClient(create_app(SECRET, WA))


def hdr(role="OWNER", tenant="T1"):
    return {"Authorization": "Bearer " + auth.encode({"role": role, "tenant_id": tenant}, SECRET)}


def test_auth_required_and_roles_enforced(client):
    assert client.get("/api/v1/audit").status_code == 401
    assert client.get("/api/v1/audit", headers={"Authorization": "Bearer junk"}).status_code == 401
    expired = auth.encode({"role": "OWNER", "tenant_id": "T1"}, SECRET, ttl_s=-10)
    assert client.get("/api/v1/audit", headers={"Authorization": "Bearer " + expired}).status_code == 401
    forged = auth.encode({"role": "OWNER", "tenant_id": "T1"}, b"other-key")
    assert client.get("/api/v1/audit", headers={"Authorization": "Bearer " + forged}).status_code == 401
    assert client.get("/api/v1/audit", headers=hdr("DRIVER")).status_code == 403


def test_audit_verify_reports_first_tampered_entry(client):
    path = "/api/v1/audit/verify"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=hdr("CLERK")).status_code == 403
    assert client.get(path, headers=hdr("CA")).json() == {"valid": True, "entries": 0, "first_bad_index": None}

    audit = client.app.state.gate.audit
    audit.append("T1", "OWNER", "OPEN")
    audit.append("T2", "OWNER", "OTHER_TENANT")
    second = audit.append("T1", "CA", "REVIEW", note="original")
    assert client.get(path, headers=hdr()).json() == {"valid": True, "entries": 2, "first_bad_index": None}

    second["note"] = "rewritten"
    expected = {"valid": False, "entries": 2, "first_bad_index": 1}
    assert client.get(path, headers=hdr("CA")).json() == expected
    assert client.get(path, headers=hdr(tenant="T2")).json() == {"valid": False, "entries": 1, "first_bad_index": None}
    assert client.get("/health").json()["audit_chain_valid"] is False
    listing = client.get("/api/v1/audit", headers=hdr()).json()
    assert {k: listing[k] for k in expected} == expected
    assert [event["sequence"] for event in listing["events"]] == [1, 2]
    assert listing["events"][1]["note"] == "rewritten"


def test_whatsapp_webhook_hmac_and_idempotency(client):
    body = json.dumps({"entry": [{"changes": [{"value": {"messages": [{"id": "wamid.1"}, {"id": "wamid.2"}]}}]}]}).encode()
    sig = "sha256=" + hmac.new(WA, body, hashlib.sha256).hexdigest()
    h = {"X-Hub-Signature-256": sig, "Content-Type": "application/json"}
    assert client.post("/api/v1/webhooks/whatsapp", content=body, headers={**h, "X-Hub-Signature-256": "sha256=bad"}).status_code == 401
    assert client.post("/api/v1/webhooks/whatsapp", content=body).status_code == 401
    assert client.post("/api/v1/webhooks/whatsapp", content=body, headers=h).json()["new_messages"] == 2
    assert client.post("/api/v1/webhooks/whatsapp", content=body, headers=h).json()["new_messages"] == 0   # replay


def test_whatsapp_verification_returns_plain_challenge(client, monkeypatch):
    monkeypatch.setenv("TAXSETU_WA_VERIFY_TOKEN", "test-verify-token")
    params = {"hub.mode": "subscribe", "hub.verify_token": "test-verify-token", "hub.challenge": "123456"}
    result = client.get("/api/v1/webhooks/whatsapp", params=params)
    assert result.status_code == 200 and result.text == "123456"
    assert result.headers["content-type"].startswith("text/plain")
    assert client.get("/api/v1/webhooks/whatsapp", params={**params, "hub.verify_token": "wrong"}).status_code == 403


def test_demo_gstr2b_recon_and_chase(client):
    inv = lambda g, n, tax: {"gstin": g, "inv_no": n, "taxable": "1000", "tax": str(tax)}
    r = client.post(f"/api/v1/gst/{G1}/reconcile-2b", headers=hdr(), json={
        "return_period": "102026",
        "purchases": [inv(G2, "INV-1", 180), inv(G2, "INV-2", 9000), inv(G2, "INV-3", 9000)],
        "gstr2b": [inv(G2, "INV1", 180)]}).json()
    assert [x["status"] for x in r["rows"]] == ["EXACT", "MISSING_2B", "MISSING_2B"]
    assert r["eligible_itc"] == "180.00" and r["deferred_itc"] == "18000.00" and r["to_chase"] == ["INV-2", "INV-3"]
    assert client.post("/api/v1/gst/27AAPFU0939F1ZX/reconcile-2b", headers=hdr(), json={
        "return_period": "1", "purchases": [], "gstr2b": []}).status_code == 422


def test_recon_details_and_audit(client):
    def inv(number, **changes):
        return {"gstin": G2, "inv_no": number, "taxable": "1000.50", "tax": "180.09", "pos": "33", **changes}

    purchases = [inv("EXACT-100", date="2026-10-01"), inv("FUZZY200"), inv("TAX300"), inv("BASE400"),
                 inv("BOTH500"), inv("POS600"), inv("MISSING700")]
    unmatched = inv("2B-ONLY800")
    gstr2b = [inv("EXACT100", date="2026-10-01"), inv("FUZZY211"), inv("TAX300", tax="200.10"),
              inv("BASE400", taxable="990.25"), inv("BOTH500", taxable="980.50", tax="176.49"),
              inv("POS600", pos="29"), unmatched]
    path = f"/api/v1/gst/{G1}/reconcile-2b"
    body = {"return_period": "102026", "purchases": purchases, "gstr2b": gstr2b}
    assert client.post(path, headers=hdr("CLERK"), json=body).status_code == 403
    response = client.post(path, headers=hdr("CA"), json=body)
    assert response.status_code == 200
    result = response.json()
    expected = [
        ("EXACT", "Matches GSTR-2B"),
        ("FUZZY", "Invoice number differs slightly (2 characters) but GSTIN and amounts match"),
        ("MISMATCH", "Tax differs by ₹20.01 (your register is lower)"),
        ("MISMATCH", "Taxable value differs by ₹10.25 (your register is higher)"),
        ("MISMATCH", "Taxable value and tax differ"),
        ("MISMATCH", "Place of supply differs"),
        ("MISSING_2B", "Not found in GSTR-2B for this supplier"),
    ]
    assert result["rows"] == [
        {"inv_no": purchase["inv_no"], "gstin": G2, "status": status, "reason": reason,
         "matched": {key: matched[key] for key in ("inv_no", "taxable", "tax", "pos")} if matched else None}
        for purchase, matched, (status, reason) in zip(purchases, [*gstr2b[:-1], None], expected)
    ]
    assert result["unmatched_2b"] == [unmatched]
    counts = {"purchases": 7, "gstr2b": 7, "exact": 1, "fuzzy": 1, "mismatch": 4, "missing_2b": 1, "unmatched_2b": 1}
    assert result["counts"] == counts

    audit = client.get("/api/v1/audit", headers=hdr()).json()
    assert audit["valid"] and audit["entries"] == 1
    event = audit["events"][0]
    metadata = {"tenant_id", "actor_role", "ts", "prev_event_hash", "event_hash", "sequence"}
    assert {key: value for key, value in event.items() if key not in metadata} == {
        "action": "RECON_COMPLETED", "period": "102026", "counts": counts,
    }


@pytest.mark.parametrize("records", ["purchases", "gstr2b"])
@pytest.mark.parametrize("field,length", [(None, 5001), ("inv_no", 65), ("gstin", 16)])
def test_recon_bounds_do_not_echo_input(client, records, field, length):
    invoice = {"gstin": G2, "inv_no": "PRIVATE-INVOICE", "taxable": "1000", "tax": "180"}
    if field:
        invoice[field] = "X" * length
    body = {"return_period": "PRIVATE-PERIOD", "purchases": [], "gstr2b": []}
    body[records] = [invoice] * (1 if field else length)
    response = client.post(f"/api/v1/gst/{G1}/reconcile-2b", headers=hdr(), json=body)
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)
    assert all(value not in response.text for value in ["PRIVATE-PERIOD", *invoice.values()])
    assert client.get("/api/v1/audit", headers=hdr()).json()["events"] == []


def test_recon_accepts_limits_and_returns_all_unmatched_2b(client):
    invoice = {"gstin": G2, "inv_no": "X" * 64, "taxable": "1000", "tax": "180", "pos": "33"}
    response = client.post(f"/api/v1/gst/{G1}/reconcile-2b", headers=hdr(), json={
        "return_period": "102026", "purchases": [], "gstr2b": [invoice] * 5000,
    })
    assert response.status_code == 200
    result = response.json()
    assert result["unmatched_2b"] == [invoice] * 5000
    assert result["counts"] == {"purchases": 0, "gstr2b": 5000, "exact": 0, "fuzzy": 0, "mismatch": 0,
                                "missing_2b": 0, "unmatched_2b": 5000}


def test_demo_mov07_72k_to_1k(client):
    body = {"mode": "DEFEND_MOV07", "gstin": G1, "vehicle_no": "TN01AB1234", "defect": "VEHICLE_TYPO",
            "declared_vehicle": "TN01AB1234", "actual_vehicle": "TN01AB1243", "valid_invoice_on_file": True, "tax_payable": "36000"}
    r = client.post("/api/v1/ewb/generate-or-defend", headers=hdr("DRIVER"), json=body).json()
    assert r["circular_64_38_applies"] and r["penalty"] == "1000" and "64/38/2018-GST" in r["draft_reply"]
    r = client.post("/api/v1/ewb/generate-or-defend", headers=hdr("DRIVER"), json={**body, "valid_invoice_on_file": False}).json()
    assert not r["circular_64_38_applies"] and r["penalty"] == "72000.00" and "NOT cited" in r["draft_reply"]


def test_ewb_generation_is_staged_not_filed(client):
    r = client.post("/api/v1/ewb/generate-or-defend", headers=hdr("CLERK"), json={
        "mode": "GENERATE_EWB", "gstin": G1, "vehicle_no": "TN01AB1234", "consignment_value": "118000", "distance_km": "250"}).json()
    assert r["required"] and r["status"] == "DRAFT_STAGED"
    assert not client.post("/api/v1/ewb/generate-or-defend", headers=hdr("CLERK"), json={
        "mode": "GENERATE_EWB", "gstin": G1, "vehicle_no": "X", "consignment_value": "40000"}).json()["required"]


def test_demo_itr4_stage_then_human_otp_files_on_mock_portal(client):
    pan = "ABCDE1234F"
    r = client.post(f"/api/v1/itr/{pan}/compute-and-stage", headers=hdr(), json={
        "digital_turnover": "14400000", "cash_turnover": "600000"}).json()
    assert r["form"] == "ITR-4" and r["presumptive"]["income"] == "912000" and r["regimes"]["new_tax"] == "0"
    did, sha = r["draft_id"], r["payload_sha256"]

    # a CA, a clerk, or a wrong tenant cannot sign for the owner
    body = lambda otp: {"draft_id": did, "payload_sha256": sha, "otp_or_signature": otp}
    assert client.post("/api/v1/hitl/authorize-filing", headers=hdr("CA"), json=body("1")).status_code == 403
    assert client.post("/api/v1/hitl/authorize-filing", headers=hdr("CLERK"), json=body("1")).status_code == 403
    assert client.post(f"/api/v1/hitl/request-otp/{did}", headers=hdr("OWNER", "T2")).status_code == 404

    assert client.post("/api/v1/hitl/authorize-filing", headers=hdr(), json=body("123456")).status_code == 409  # no OTP issued
    otp = client.post(f"/api/v1/hitl/request-otp/{did}", headers=hdr()).json()["mock_otp"]
    ok = client.post("/api/v1/hitl/authorize-filing", headers=hdr(), json=body(otp)).json()
    assert ok["status"] == "FILED_VERIFIED" and ok["ack_type"] == "ITR-V" and ok["simulated"] is True

    log = client.get("/api/v1/audit", headers=hdr()).json()
    assert log["valid"] and [e["action"] for e in log["events"]] == ["RETSAVE", "FILING_REJECTED", "OTP_ISSUED", "RETFILE_HITL"]   # the no-OTP attempt is audited
    assert client.get("/api/v1/audit", headers=hdr("OWNER", "T2")).json()["events"] == []     # tenant-scoped


def test_itr_q7_stcg_flips_to_itr3_and_cash_breach_blocks_presumptive(client):
    r = client.post("/api/v1/itr/ABCDE1234F/compute-and-stage", headers=hdr(), json={
        "digital_turnover": "18000000", "stcg_111a": "15000"}).json()
    assert r["form"] == "ITR-3"
    r = client.post("/api/v1/itr/ABCDE1234F/compute-and-stage", headers=hdr(), json={
        "digital_turnover": "24600000", "cash_turnover": "1400000"}).json()
    assert r["presumptive"]["eligible"] is False and "limit" in r["presumptive"]["reason"]
    assert client.post("/api/v1/itr/BADPAN/compute-and-stage", headers=hdr(), json={}).status_code == 422


def test_refund_pathway_blocks_itr_u(client):
    r = client.get("/api/v1/refund-pathway", headers=hdr(), params={"ay_start_year": 2024, "today": "2026-11-07"}).json()
    assert r["pathway"] == "SEC_119_2B" and r["itr_u_allowed"] is False


def test_sandbox_storyline_endpoint_runs_all_agents_and_the_gate():
    from fastapi.testclient import TestClient
    from taxsetu_api.main import create_app
    c = TestClient(create_app(b"s"))
    assert "Kosh AI" in c.get("/").text
    d = c.get("/api/v1/demo/storyline").json()
    assert d["simulated"] and [s["agent"] for s in d["steps"]][-1] == "Human gate" and len(d["steps"]) == 6
    facts = {k: v for s in d["steps"] for k, v in s["facts"]}
    assert facts["Pay now (net base)"] == "Rs 98000.00" and facts["TDS u/s 194C withheld"] == "Rs 2000.00"
    assert facts["Wrong OTP"].startswith("REFUSED") and facts["Hash chain intact"] == "True"
    assert "Rs 1000" in facts["1-digit plate typo, invoice on file"].replace(",", "") and "72000" in facts["Same notice, NO invoice on file"]
    assert len(c.get("/api/v1/demo/storyline").json()["steps"]) == 6   # fresh gate per call: repeatable, no leaked state
