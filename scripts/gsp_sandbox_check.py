"""Run once against a GSP SANDBOX to learn whether this client matches the real GSP. Saves a tiny GSTR-3B draft for a SANDBOX GSTIN (never files) and reports what differs.
Usage: TAXSETU_GSP_BASE_URL=... TAXSETU_GSP_CLIENT_ID=... TAXSETU_GSP_CLIENT_SECRET=... TAXSETU_GSP_PUBLIC_KEY=<pem or path> \
       python scripts/gsp_sandbox_check.py <SANDBOX_GSTIN> <portal_username> <period MMYYYY>
Route/header differences are fixed with TAXSETU_GSP_AUTH_PATH / TAXSETU_GSP_RETURN_PATH (the header names live in GspConfig.header_names)."""
import argparse
import getpass
import json
import os
import sys
from decimal import Decimal
from pathlib import Path

import httpx

from taxsetu_api import gsp_2b, gsp_live
from taxsetu_engine import recon


def reconcile_2b(argv):
    parser = argparse.ArgumentParser(description="Reconcile detailed B2B invoices from the Sandbox.co.in test environment.")
    parser.add_argument("gstin", help="test buyer GSTIN")
    parser.add_argument("period", help="MMYYYY")
    parser.add_argument("purchases", type=Path, help="JSON array of normalized purchase rows")
    parser.add_argument("--fixture", type=Path, help="read a saved provider-format JSON response without network calls")
    args = parser.parse_args(argv)
    purchases = gsp_2b.purchase_rows(json.loads(args.purchases.read_text(encoding="utf-8-sig"), parse_float=Decimal))
    if args.fixture:
        rows = gsp_2b.parse_document(json.loads(args.fixture.read_text(encoding="utf-8-sig"), parse_float=Decimal), args.gstin, args.period)
        source = "offline fixture"
    else:
        key, token = os.getenv("SANDBOX_GST_API_KEY", ""), os.getenv("SANDBOX_GST_TAXPAYER_TOKEN", "")
        if os.getenv("SANDBOX_GST_API_SECRET"):  # exchange the key + secret for the short-lived access token
            auth = httpx.post("https://test-api.sandbox.co.in/authenticate", timeout=30,
                              headers={"x-api-key": key, "x-api-secret": os.environ["SANDBOX_GST_API_SECRET"], "x-api-version": "1.0.0"})
            auth.raise_for_status()
            token = auth.json()["data"]["access_token"]
        rows = gsp_2b.fetch_test_2b(args.gstin, args.period, key, token)
        source = "Sandbox.co.in test API"
    result = recon.reconcile(purchases, rows)
    print(f"Source: {source} | Purchase rows: {len(purchases)} | B2B statement rows: {len(rows)}")
    for status in ("EXACT", "FUZZY", "MISMATCH", "MISSING_2B"):
        print(f"{status}: {sum(row['status'] == status for row in result['rows'])}")
    print(f"Only in GSTR-2B: {len(result['unmatched_2b'])}")


def step(name, fn):
    try:
        r = fn()
        print(f"OK    {name}")
        return r
    except gsp_live.GspError as e:
        print(f"FAIL  {name}: {e}\n      -> compare with docs/GSP.md 'Sandbox run': check the route/header names your GSP documents, then re-run")
        sys.exit(1)


def main(argv):
    if argv[:1] == ["reconcile-2b"]:
        reconcile_2b(argv[1:])
        return
    if len(argv) != 3:
        sys.exit(__doc__ + "\nRead-only GSTR-2B: gsp_sandbox_check.py reconcile-2b <GSTIN> <MMYYYY> <purchases.json>")
    gstin, user, period = argv
    cfg = gsp_live.GspConfig.from_env()
    if cfg is None:
        sys.exit("set TAXSETU_GSP_BASE_URL, TAXSETU_GSP_CLIENT_ID, TAXSETU_GSP_CLIENT_SECRET and TAXSETU_GSP_PUBLIC_KEY first")
    if "sandbox" not in cfg.base_url.lower() and input(f"{cfg.base_url} does not look like a sandbox. Type YES to continue: ") != "YES":
        sys.exit("stopped")
    s = gsp_live.GspSession(cfg, gstin, user)
    step("request OTP (GSTN texts the taxpayer's mobile)", s.request_otp)
    step("verify OTP and open a session", lambda: s.verify_otp(getpass.getpass("OTP from the sandbox taxpayer: ").strip()))
    reply = step("RETSAVE a GSTR-3B draft", lambda: s.call("RETSAVE", "GSTR3B", period, {"gstin": gstin, "fp": period, "sup_details": {}}))
    print("reply keys:", sorted(reply))
    print("OK    the client needs reference_id/ref_id in the reply" if (reply.get("reference_id") or reply.get("ref_id")) else
          "DIFF  no reference_id/ref_id in the reply: map your GSP's field in LivePortalProvider.file (gsp_live.py)")
    print("Nothing was filed. Paste the 'reply keys' line and any FAIL/DIFF lines into the project so the client can be adjusted.")


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except (gsp_live.GspError, OSError, ValueError) as exc:
        sys.exit(f"FAIL  {exc}")
