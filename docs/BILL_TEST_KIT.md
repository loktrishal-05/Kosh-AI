# Bill photo accuracy test kit

## Purpose

This kit defines how to collect about 50 real supplier bills from pilot shops and measure how accurately Kosh AI reads bill photos. Once the benchmark runs, we will publish field-level accuracy, the share of bills sent back for human review, and the silent-error rate instead of claiming photo accuracy from synthetic text tests.

## Consent and privacy

- Obtain written consent from the shop owner before taking any bill photo.
- Follow the Digital Personal Data Protection Act 2023 mindset:
  - **Purpose limitation:** use the photos only to test and measure Kosh AI bill-reading accuracy for this prototype.
  - **Minimum data:** collect only the ~50 bills required for the benchmark and no extra customer or financial records.
  - **Delete after the test:** delete the raw bill photos and working copies from the phone and laptop once `bills/report.json` and `bills/report.md` are generated and verified.
- **Never commit bills to git.** Store bill photos and `bills/truth.csv` only inside the local `bills/` folder on the team lead's laptop (gitignored in the main repo; confirm `bills/` is ignored in `.gitignore` before saving files there).
- Mask customer phone numbers and personal customer names before photographing or saving if they appear on the bill. Keep the supplier name, supplier GSTIN, invoice number, invoice date, taxable value, GST rate and total amount legible because those are the fields under test.

### Consent form template (English)

*Note: Hindi and Kannada versions of this form should be prepared and checked by a native speaker before showing them to shop owners.*

```text
CONSENT TO PHOTOGRAPH SAMPLE SUPPLIER BILLS FOR TESTING

Project: Kosh AI (GAVS Tech4Bharat prototype evaluation)
Team lead / collector: ___________________________
Date: ___________________________

Shop / business name: ___________________________
Owner name: ___________________________

What we are collecting:
- Phone photos of ____ sample supplier purchase bills.
- Customer names and customer phone numbers will be masked before saving.
- Supplier name, supplier GSTIN, invoice number, date and bill amounts remain visible to test software accuracy.

How the photos will be used:
- Used only to test how accurately Kosh AI reads bill fields.
- Stored only on the team lead's password-protected laptop during the test and never uploaded publicly or committed to source control.
- Only combined accuracy percentages (never bill photos or shop details) will be published in our evaluation report.
- All bill photos will be permanently deleted once the test report is generated.

Participation is voluntary. You may decline or ask us to delete any photo at any time before deletion.

Owner signature: ___________________________   Date: _______________
Collector signature: _______________________   Date: _______________
```

## What to collect

Aim for about 50 real supplier bills across these four categories:

| `kind` | Target count | Description |
|---|---:|---|
| `printed` | 25 | Printed A4 or A5 GST tax invoices |
| `thermal` | 10 | Thermal-printer receipts and retail bills |
| `handwritten` | 10 | Handwritten paper bills |
| `hard` | 5 | Crumpled, angled or low-light bills |

Photo requirements:

- Take photos on a normal phone camera, not a flatbed scanner.
- Save as JPG, PNG or WebP, under 5 MB per file (matching the workbench limit in **Have a supplier bill?** and `POST /api/v1/tally/invoice`).

## File naming

Save each photo inside `bills/` using three-digit zero-padded names:

- `bills/B001.jpg`
- `bills/B002.jpg`
- `bills/B003.jpg`

If a photo is PNG or WebP, keep `.png` or `.webp` in both the filename and the `file` column of `bills/truth.csv`.

## The truth sheet (`bills/truth.csv`)

Create `bills/truth.csv` by having a person read the **original paper bill**, not the phone photo. Use this exact header:

```csv
file,kind,supplier_name,supplier_gstin,invoice_no,invoice_date,taxable,rate,total_amount
```

Formatting rules:

- `kind`: one of `printed`, `thermal`, `handwritten` or `hard`.
- `invoice_date`: `YYYY-MM-DD`.
- `taxable` and `total_amount`: plain numbers with no commas and no `Rs` symbol (for example `125000.00`).
- `rate`: plain number with no `%` symbol (for example `18`).
- Leave a cell empty if the paper bill does not show that field.

Example rows using synthetic placeholders (delete these example rows before scoring real bills):

```csv
file,kind,supplier_name,supplier_gstin,invoice_no,invoice_date,taxable,rate,total_amount
B001.jpg,printed,Sample Traders,29ZZZZZ0101Z1ZO,ST-2026-001,2026-11-12,125000.00,18,147500.00
B002.jpg,thermal,Example Hardware,29ZZZZZ0202Z1ZO,EH-418,2026-11-15,4000.00,12,4480.00
```

Before running the benchmark, ask a second person to double-check 10 random rows in `bills/truth.csv` against the paper bills.

## Running the test

First run the offline self-check to verify the test script without network calls:

```powershell
.venv/Scripts/python scripts/bill_accuracy.py --self-test
```

Then run the live benchmark against the `bills/` folder:

```powershell
.venv/Scripts/python scripts/bill_accuracy.py --dir bills --provider groq
```

The script writes its outputs to `bills/report.json` and `bills/report.md`. Add `--pause 1` if the free tier rate-limits, and `--provider claude` (with `ANTHROPIC_API_KEY`) to compare Claude on the same bills.

### Synthetic baseline (before real bills arrive)

`scripts/make_sample_bills.py` renders made-up bills in the same four kinds (printed, thermal, handwritten, hard) with Indian printing habits such as lakh commas and DD/MM/YYYY dates, plus their `truth.csv`:

```powershell
.venv/Scripts/python scripts/make_sample_bills.py --out bills_synthetic --count 40
.venv/Scripts/python scripts/bill_accuracy.py --dir bills_synthetic --provider groq --pause 1 --source "synthetic rendered photos"
```

Rendered pages are cleaner than phone photos of paper, so this baseline flatters the model. Label it as synthetic wherever it appears. First results: [the live check notes](LIVE_CLAUDE.md#bill-photo-baseline-2-dec-2026-groq-qwenqwen38-27b-synthetic-photos).

### Measuring a change to the app's checks

Everything after the model's reading is deterministic code. To measure a change to `bill_to_draft` without paying for new model calls, keep the earlier `report.json` and re-judge its readings:

```powershell
.venv/Scripts/python scripts/bill_accuracy.py --dir bills --rescore bills/report_before.json
```

Failed requests (for example HTTP 429 rate limits) are left out of every percentage and listed as request errors.

### What the report shows

- **Per-field accuracy:** how often each extracted field (`supplier_name`, `supplier_gstin`, `invoice_no`, `invoice_date`, `taxable`, `rate`, `total_amount`) matches `bills/truth.csv`.
- **"Needs review" rate:** the share of bills the app sends back to a person as questions or warning flags (for example unreadable required fields, invalid GSTIN checksum, non-standard GST rate or `TOTAL_MISMATCH`) rather than accepting silently.
- **"Silent error" rate:** the share of bills the app would have accepted into a draft with a wrong field. This is the metric that matters most for safety: a flagged bill only takes seconds for a human to fix, whereas a silent error can reach the books.

## How to publish results

Current status: `[PENDING: live bill-photo accuracy]`.

When the run finishes:

1. Copy the summary table from `bills/report.md` into [the live check notes](LIVE_CLAUDE.md) (`docs/LIVE_CLAUDE.md`) and the [presentation deck](../apps/ca-workbench-web/public/deck/slides.html).
2. State the exact number of bills tested, the model name and the date of the run.
3. Never publish, share or commit any bill image; publish only the aggregate summary figures.
