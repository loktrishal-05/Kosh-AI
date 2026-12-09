import json
from decimal import Decimal
from pathlib import Path

import httpx
import pytest
from taxsetu_api import gsp_2b
from taxsetu_api.gsp_live import GspError
from taxsetu_engine.recon import reconcile

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
BUYER, PERIOD = "29ABCDE1234F1ZW", "102026"


def load(name):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"), parse_float=Decimal)


def test_fetches_only_the_test_endpoint_and_reconciles_detailed_invoices():
    def get(url, *, headers, timeout, follow_redirects):
        assert url == "https://test-api.sandbox.co.in/gst/compliance/tax-payer/gstrs/gstr-2b/2026/10"
        assert headers["authorization"] == "test-token" and headers["x-api-key"] == "test-key"
        assert timeout == 30 and not follow_redirects
        return httpx.Response(200, request=httpx.Request("GET", url), content=(FIXTURES / "sandbox_2b_b2b.json").read_bytes())

    invoices = gsp_2b.fetch_test_2b(BUYER, PERIOD, "test-key", "test-token", get=get)
    assert invoices[0].tax == Decimal("180.02")
    result = reconcile(gsp_2b.purchase_rows(load("sandbox_2b_purchases.json")), invoices)
    assert [row["status"] for row in result["rows"]] == ["EXACT", "FUZZY", "MISMATCH", "MISSING_2B"]
    assert [row.inv_no for row in result["unmatched_2b"]] == ["ONLY-2B"]


def test_rejects_wrong_taxpayer_or_period_and_summary_only_response():
    reply = load("sandbox_2b_b2b.json")
    with pytest.raises(GspError, match="different GSTIN or period"):
        gsp_2b.parse_document(reply, BUYER, "112026")
    del reply["data"]["data"]["data"]["docdata"]
    with pytest.raises(GspError, match="detailed docdata.b2b"):
        gsp_2b.parse_document(reply, BUYER, PERIOD)


def test_parses_a_real_sandbox_response_with_line_items_and_non_checksum_test_gstins():
    # Captured from the Sandbox.co.in test environment (Dec 2023); amounts live in items[], and its test GSTINs fail the real checksum.
    invoices = gsp_2b.parse_document(load("sandbox_2b_real_dec2023.json"), "29AAACQ3770E000", "122023")
    assert len(invoices) == 24
    assert (invoices[0].taxable, invoices[0].tax) == (Decimal("1950"), Decimal("351"))
