"""Render synthetic supplier-bill photos plus their truth.csv, for a baseline run of scripts/bill_accuracy.py before real bills arrive.

Four looks like the real test kit: printed A4 GST invoices, narrow thermal receipts, handwritten bills and "hard" photos (tilted,
dim, blurred). Indian printing habits are kept on purpose: lakh commas (1,25,000.00), DD/MM/YYYY and "03 Nov 2026" dates, "Rs" and "₹".
All names and GSTINs are made up (valid checksum, fake PAN). Needs Chrome or Edge for the headless screenshots.

    .venv/Scripts/python scripts/make_sample_bills.py --out bills_synthetic --count 40
ponytail: rendered pages are cleaner than phone photos of paper, so this baseline flatters the model; real bills are the real test."""
import argparse
import csv
import html
import random
import shutil
import subprocess
import tempfile
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from taxsetu_engine.gst import gstin_check_char

FIELDS = ("supplier_name", "supplier_gstin", "invoice_no", "invoice_date", "taxable", "rate", "total_amount")
KINDS = ("printed", "thermal", "handwritten", "hard")
WORDS = ("Sri Lakshmi", "Ganesh", "Balaji", "Annapurna", "Kaveri", "Nandini", "Shree Ram", "Mahalakshmi", "Venkateshwara", "Sai",
         "Tirumala", "Mysore", "Malnad", "Hampi", "Deccan", "Coastal", "Vijaya", "Jai Hind", "Royal", "New India")
TRADES = ("Traders", "Enterprises", "Agencies", "Stores", "Distributors", "Wholesale", "Provisions", "Suppliers", "Sales Corporation")
ITEMS = ("Toor dal 30 kg", "Sunflower oil 15 L", "Sugar 50 kg", "Basmati rice 25 kg", "Detergent cartons", "Biscuit cases",
         "LED bulbs box", "PVC pipes", "Notebooks bundle", "Tea dust 10 kg", "Masala packets", "Soap cartons")
STATES = ("29", "29", "29", "33", "32", "27", "36", "07", "24")
CHROME = (r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")


def gstin(rng: random.Random) -> str:
    pan = "".join(rng.choice("ABCDEFGHJKLMNPRSTUVWXYZ") for _ in range(5)) + f"{rng.randrange(10000):04d}" + rng.choice("ABCDEFGHJKLMNPRSTUVWXYZ")
    first = rng.choice(STATES) + pan + str(rng.randint(1, 3)) + "Z"
    return first + gstin_check_char(first)


def lakh(x: Decimal) -> str:
    """1,25,000.00 style grouping, as Indian bills print it."""
    whole, frac = f"{x:.2f}".split(".")
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ",".join(([head] if head else []) + groups + [tail]) + "." + frac


def bill(rng: random.Random, i: int) -> dict:
    taxable = Decimal(rng.choice((rng.randint(300, 5000), rng.randint(5000, 60000), rng.randint(60000, 250000)))) + Decimal(rng.choice((0, 0, 50, 25))) / 100
    rate = Decimal(rng.choice(("5", "5", "12", "18", "18", "18", "28")))
    total = (taxable * (1 + rate / 100)).quantize(Decimal("0.01"), ROUND_HALF_UP)
    day = date(2026, 4, 1) + timedelta(days=rng.randrange(240))
    name = f"{rng.choice(WORDS)} {rng.choice(TRADES)}"
    prefix = "".join(w[0] for w in name.split())[:3].upper()
    return {"file": f"S{i:03d}.png", "kind": KINDS[i % len(KINDS)], "supplier_name": name, "supplier_gstin": gstin(rng),
            "invoice_no": rng.choice((f"{prefix}/{rng.randint(1, 999):03d}/26-27", f"{prefix}-{rng.randint(100, 9999)}", f"{rng.randint(1, 4999)}")),
            "invoice_date": day.isoformat(), "taxable": f"{taxable:.2f}", "rate": str(rate), "total_amount": f"{total:.2f}",
            "_day": day, "_item": rng.choice(ITEMS), "_datefmt": rng.choice(("%d/%m/%Y", "%d-%m-%Y", "%d %b %Y", "%d.%m.%Y"))}


def page(b: dict, rng: random.Random) -> tuple[str, int, int]:
    e = lambda s: html.escape(str(s))
    taxable, rate, total = Decimal(b["taxable"]), Decimal(b["rate"]), Decimal(b["total_amount"])
    half = (total - taxable) / 2
    when = b["_day"].strftime(b["_datefmt"])
    kind = b["kind"]
    if kind == "thermal":
        body = f"""<div class=t><b>{e(b['supplier_name']).upper()}</b><br>GSTIN:{e(b['supplier_gstin'])}<br>------------------------------<br>
        TAX INVOICE<br>Bill No: {e(b['invoice_no'])}<br>Date  : {e(when)}<br>------------------------------<br>{e(b['_item'])}<br>
        Taxable Amt      {lakh(taxable)}<br>CGST {rate / 2}%       {lakh(half)}<br>SGST {rate / 2}%       {lakh(half)}<br>
        ------------------------------<br><b>NET AMT  Rs {lakh(total)}</b><br>------------------------------<br>Thank you. Visit again</div>"""
        css, w, h = "body{background:#efece4}.t{font:15px/1.45 'Courier New',monospace;width:330px;margin:18px auto;background:#fbfaf5;padding:18px;white-space:pre-wrap;color:#333;filter:contrast(.85)}", 420, 760
    elif kind == "handwritten":
        body = f"""<div class=h><div class=c>{e(b['supplier_name'])}</div><div>GSTIN {e(b['supplier_gstin'])}</div><div>Bill no. {e(b['invoice_no'])} &nbsp;&nbsp; Dt. {e(when)}</div>
        <div>{e(b['_item'])}</div><div>Amount ........ {lakh(taxable)}</div><div>GST {rate}% .... {lakh(total - taxable)}</div><div><u>Total ₹ {lakh(total)}</u></div></div>"""
        css = ("body{background:#d9d2c3}.h{font:26px/2.1 'Segoe Print','Ink Free','Segoe Script',cursive;color:#1d2a6b;background:#fffdf4 repeating-linear-gradient(#fffdf4 0 52px,#a9c4e8 53px 54px);"
               "width:780px;margin:24px auto;padding:30px 40px;transform:rotate(-1.2deg)}.c{font-size:34px}")
        w, h = 880, 760
    else:
        rows = f"<tr><td>1</td><td>{e(b['_item'])}</td><td>{lakh(taxable)}</td></tr>"
        body = f"""<div class=p><h1>{e(b['supplier_name'])}</h1><p class=s>No. {rng.randint(1, 300)}, Market Road · GSTIN: <b>{e(b['supplier_gstin'])}</b></p><h2>TAX INVOICE</h2>
        <p>Invoice No: <b>{e(b['invoice_no'])}</b> &nbsp;&nbsp;&nbsp; Invoice Date: <b>{e(when)}</b></p><table><tr><th>#</th><th>Description</th><th>Taxable value (Rs)</th></tr>{rows}</table>
        <table class=r><tr><td>Taxable value</td><td>{lakh(taxable)}</td></tr><tr><td>CGST @ {rate / 2}%</td><td>{lakh(half)}</td></tr><tr><td>SGST @ {rate / 2}%</td><td>{lakh(half)}</td></tr>
        <tr><th>Grand total</th><th>₹ {lakh(total)}</th></tr></table><p class=s>Certified that the particulars given above are true and correct.</p></div>"""
        css = ("body{background:#cfcac0}.p{font:17px/1.5 Arial,sans-serif;width:760px;margin:26px auto;background:#fff;padding:36px;color:#222}h1{margin:0;font-size:30px}"
               "h2{text-align:center;border:1px solid #444;padding:4px}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #666;padding:6px 10px;text-align:left}"
               ".r{width:55%;margin-left:45%}.s{font-size:13px;color:#555}")
        w, h = 860, 1000
        if kind == "hard":
            css += f".p{{transform:rotate({rng.choice((-1, 1)) * rng.uniform(3, 6):.1f}deg);filter:blur(.9px) brightness(.72) contrast(.8)}}"
    return f"<!doctype html><meta charset=utf-8><style>{css}</style>{body}", w, h


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", type=Path, default=Path("bills_synthetic"))
    p.add_argument("--count", type=int, default=40)
    p.add_argument("--seed", type=int, default=2026)
    a = p.parse_args(argv)
    chrome = next((c for c in CHROME if Path(c).is_file()), shutil.which("chrome") or shutil.which("google-chrome"))
    if not chrome:
        raise SystemExit("Chrome or Edge is needed for the screenshots.")
    rng = random.Random(a.seed)
    a.out.mkdir(parents=True, exist_ok=True)
    bills = [bill(rng, i) for i in range(1, a.count + 1)]
    with tempfile.TemporaryDirectory() as tmp:
        for b in bills:
            doc, w, h = page(b, rng)
            src = Path(tmp) / (b["file"] + ".html")
            src.write_text(doc, encoding="utf-8")
            subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--window-size={w},{h}",
                            f"--screenshot={(a.out / b['file']).resolve()}", src.resolve().as_uri()], check=True, capture_output=True, timeout=60)
    with open(a.out / "truth.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=["file", "kind", *FIELDS], extrasaction="ignore")
        wr.writeheader()
        wr.writerows(bills)
    print(f"{len(bills)} synthetic bills and truth.csv written to {a.out}")


if __name__ == "__main__":
    main()
