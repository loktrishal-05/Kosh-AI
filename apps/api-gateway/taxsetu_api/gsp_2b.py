"""Read-only adapter for the Sandbox.co.in test environment's detailed GSTR-2B."""
import re
from decimal import Decimal, InvalidOperation

import httpx
from taxsetu_engine import recon

from .gsp_live import GspError

TEST_URL = "https://test-api.sandbox.co.in/gst/compliance/tax-payer/gstrs/gstr-2b"
MONTH = re.compile(r"(?:0[1-9]|1[0-2])20[0-9]{2}")
MAX_INVOICES = 5000
# ponytail: Sandbox test GSTINs fail the real checksum, so this test-only adapter checks the 15-character shape; bill reading keeps the checksum.
GSTIN_SHAPE = re.compile(r"[0-9A-Z]{15}")


def _amount(value) -> Decimal:
    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        raise GspError("invalid invoice amount") from None
    if not amount.is_finite() or not 0 <= amount <= 10**12:
        raise GspError("invalid invoice amount")
    return amount


def _invoice(gstin, number, taxable, tax, pos="") -> recon.Inv:
    if not isinstance(gstin, str) or not GSTIN_SHAPE.fullmatch(gstin):
        raise GspError("invalid supplier GSTIN")
    if not isinstance(number, str) or len(number) > 64 or not recon.norm_inv(number):
        raise GspError("invalid invoice number")
    if not isinstance(pos, str) or pos and not re.fullmatch(r"[0-9]{2}", pos):
        raise GspError("invalid place of supply")
    return recon.Inv(gstin, number, _amount(taxable), _amount(tax), pos)


def purchase_rows(rows: list) -> list[recon.Inv]:
    if not isinstance(rows, list) or not 0 < len(rows) <= MAX_INVOICES:
        raise GspError("provide 1 to 5000 purchase rows")
    try:
        return [_invoice(row["gstin"], row["inv_no"], row["taxable"], row["tax"], row.get("pos", "")) for row in rows]
    except (AttributeError, KeyError, TypeError):
        raise GspError("purchase rows need gstin, inv_no, taxable and tax") from None


def parse_document(reply: dict, buyer: str, period: str) -> list[recon.Inv]:
    try:
        if reply["code"] != 200 or str(reply["data"]["status_cd"]) != "1":
            raise GspError("the test provider returned an unsuccessful 2B response")
        document = reply["data"]["data"]["data"]
        if document["gstin"] != buyer or document["rtnprd"] != period:
            raise GspError("the statement belongs to a different GSTIN or period")
        suppliers = document["docdata"]["b2b"]
        if not isinstance(suppliers, list):
            raise TypeError
        rows = []
        for supplier in suppliers:
            invoices = supplier["inv"]
            if not isinstance(invoices, list):
                raise TypeError
            for invoice in invoices:
                if len(rows) >= MAX_INVOICES:
                    raise GspError("the statement exceeds 5000 B2B invoices")
                lines = invoice.get("items") or [invoice]  # the real response lists tax per line item and omits zero-tax keys
                taxable = sum((_amount(line["txval"]) for line in lines), Decimal(0))
                tax = sum((_amount(line.get(key, 0)) for line in lines for key in ("igst", "cgst", "sgst")), Decimal(0))
                rows.append(_invoice(supplier["ctin"], invoice["inum"], taxable, tax, invoice.get("pos", "")))
        return rows
    except (AttributeError, KeyError, TypeError):
        raise GspError("expected detailed docdata.b2b invoices in the provider response") from None


def fetch_test_2b(buyer: str, period: str, api_key: str, access_token: str, *, get=httpx.get) -> list[recon.Inv]:
    if not GSTIN_SHAPE.fullmatch(buyer) or not MONTH.fullmatch(period):
        raise GspError("enter a valid sandbox GSTIN and an MMYYYY period")
    if not api_key or not access_token:
        raise GspError("set SANDBOX_GST_API_KEY and SANDBOX_GST_TAXPAYER_TOKEN")
    try:
        response = get(f"{TEST_URL}/{period[2:]}/{period[:2]}", timeout=30, follow_redirects=False,
                       headers={"authorization": access_token, "x-api-key": api_key, "x-api-version": "1.0.0"})
        response.raise_for_status()
        reply = response.json(parse_float=Decimal)
    except httpx.HTTPStatusError as exc:
        raise GspError(f"the 2B test endpoint returned HTTP {exc.response.status_code}") from None
    except (httpx.RequestError, ValueError):
        raise GspError("could not read the response from the 2B test endpoint") from None
    return parse_document(reply, buyer, period)
