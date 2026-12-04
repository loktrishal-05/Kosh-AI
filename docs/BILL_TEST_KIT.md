# Bill photo accuracy test kit

## Purpose

This kit defines how to collect about 50 real supplier bills from pilot shops and measure field-level accuracy, the share sent back for human review, and the silent-error rate.

## Consent and privacy

- Obtain written consent from the shop owner before taking any bill photo.
- Follow the Digital Personal Data Protection Act 2023 mindset:
  - **Purpose limitation:** use the photos only to test and measure Kosh AI bill-reading accuracy for this prototype.
  - **Minimum data:** collect only the ~50 bills required for the benchmark and no extra customer or financial records.
  - **Delete after the test:** once the aggregate report is verified, delete the photos from the phone and laptop along with working copies, `truth.csv` and `report.json`. The JSON holds raw model readings. Keep only the aggregate Markdown report.
- Store local working files in the gitignored `bills/` folder on the team lead's password-protected laptop. Pause camera cloud backup for the session and keep these photos and readings out of git, messaging apps and public demo accounts.
- Mask customer details, payment identifiers, QR codes and other details outside the test fields before taking the photo. Keep the supplier name, supplier GSTIN, invoice number, invoice date, taxable value, GST rate and total amount legible.
- The benchmark sends the masked photos to Groq for inference. Check the project's retention setting and fill in the consent form before collecting photos. Groq offers Zero Data Retention for inference and may otherwise retain inputs and outputs for reliability or abuse monitoring. [Groq Data Controls](https://console.groq.com/docs/your-data)
- A pilot session that uploads the same photos through the hosted workbench also sends them through Kosh AI's hosted API and its configured model provider. Record those services and their retention in the consent form if using that path. Use generated bills for any hosted path outside the participant's consent.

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
- Customer details, payment identifiers and QR codes will be masked before taking the photo.
- Supplier name, supplier GSTIN, invoice number, date and bill amounts remain visible to test software accuracy.

How the photos will be used:
- Used to test how accurately Kosh AI reads bill fields and, if agreed below, to time the same task during the pilot.
- The masked photos will be sent to Groq's hosted model to read the fields. Groq's retention setting for this test: ___________________
- For the optional timing session, the masked photos will also be sent through Kosh AI's hosted service and its configured model provider.
  Services and retention for that session: ___________________
  I agree to this additional use: [ ] Yes  [ ] No
- We will publish only combined results, with individual bills and shop details kept private.
- Once we verify the report, we will delete the photos and individual readings from our devices. The services listed above handle their copies according to the stated retention settings.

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

Before running the benchmark, ask a second person to double-check 10 random rows in `bills/truth.csv` against the paper bills. Freeze the list before seeing any model results. For invoices with several GST rates, leave the single-rate field blank unless the bill has one overall rate. Use the combined GST rate when the bill shows CGST and SGST for the same rate.

## Running the test

Run the offline scoring self-test and check the actual dataset before uploading any photos:

```powershell
.venv/Scripts/python scripts/bill_accuracy.py --self-test
.venv/Scripts/python scripts/bill_accuracy.py --dir bills --check
```

Run the live benchmark once consent covers the selected provider. The Groq run uses `XAI_API_KEY` and `XAI_BASE_URL=https://api.groq.com/openai/v1` in the local environment or gitignored `.env`.

```powershell
.venv/Scripts/python scripts/bill_accuracy.py --dir bills --provider groq --pause 1 --source "real shop bill photos"
```

The script writes the private readings to `bills/report.json` and the aggregate report to `bills/report.md`. Back up both locally before rerunning, since the next run replaces them. Changing providers also changes which service sees the photos, so use a different provider for real photos only if the signed consent covers it.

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

Failed requests (for example HTTP 429 rate limits) are excluded from the accuracy denominator and reported alongside the number scored. The script writes the report and exits with code 1 if any requests fail. A run with zero scorable responses shows `N/A` for every rate.

### What the report shows

- **Per-field accuracy:** how often each extracted field (`supplier_name`, `supplier_gstin`, `invoice_no`, `invoice_date`, `taxable`, `rate`, `total_amount`) matches `bills/truth.csv`.
- **"Needs review" rate:** the share of bills the app sends back to a person as questions or warning flags (for example unreadable required fields, invalid GSTIN checksum, non-standard GST rate or `TOTAL_MISMATCH`) rather than accepting silently.
- **"Silent error" rate:** the share of bills the app would have accepted into a draft with a wrong field. This is the metric that matters most for safety: a flagged bill only takes seconds for a human to fix, whereas a silent error can reach the books.

## How to publish results

Current status: `[PENDING: live bill-photo accuracy]`.

When the run finishes:

1. Publish the aggregate figures in the [live check notes](LIVE_CLAUDE.md), [README](../README.md) and [presentation deck](../apps/ca-workbench-web/public/deck/slides.html).
2. Include the run date, provider, model, number attempted and number scored. If requests failed, include that count alongside the rates.
