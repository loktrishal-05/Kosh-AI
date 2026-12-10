# Running the live check

No live Claude result exists yet. The harness covers 25 synthetic shop narrations and eight synthetic supplier bills in plain text. It compares ledger labels from both Claude methods and checks exact strings for seven bill fields. The GST rates are fixture inputs.

From the repository root, use the project virtual environment with the `taxsetu-agents[claude]` extra installed. Set `ANTHROPIC_API_KEY` in your shell and run:

```powershell
.venv/Scripts/python -m scripts.live_claude_check
```

The default model is `claude-haiku-5-5`. Set `TAXSETU_LLM_MODEL` to select a different model. Use `--limit 2` for one narration and one bill, or run all 33 cases for up to 58 requests. Each request caps output at 1,500 tokens and uses zero SDK retries. Add `--prices INPUT OUTPUT` with your model's current USD prices per million uncached tokens to estimate cost from reported usage. Cache tokens are counted separately and excluded from that estimate.

For an offline smoke test, run `.venv/Scripts/python -m scripts.live_claude_check --fake`. Fake mode replays the fixture labels to verify the harness. Both modes overwrite the gitignored `scripts/live_report.json`, which identifies the mode. A case passes when every field under test matches and every response passes its schema check. Any failed case produces exit status 1. Setup and argument errors produce exit status 2.

## Running with a Grok (xAI) key instead

Put `XAI_API_KEY=...` in the gitignored `.env` at the repo root, then:

    python scripts/live_claude_check.py --provider grok --list-models   # pick a model your key can use
    TAXSETU_GROK_MODEL=<model> python scripts/live_claude_check.py --provider grok --limit 5

The same prompts, schemas and downstream re-validation are used (`taxsetu_agents/grok_client.py` adapts xAI's OpenAI-compatible API). A Grok result shows the pipeline works with a hosted model; it says nothing about Claude's accuracy. With no `ANTHROPIC_API_KEY`, the API server also uses Grok for AI assist when `XAI_API_KEY` is set. Bill-photo reading needs a vision-capable Grok model and has not been tried.

## Verifying the Lyzr deployment

In Lyzr Studio, configure distinct invoice and explanation agents using `BILL_SYSTEM` and `ANSWER_SYSTEM` from `packages/agents/taxsetu_agents/claude_llm.py`. Use a vision-capable model for the invoice agent. Provision `LYZR_API_KEY`, `LYZR_INVOICE_AGENT_ID`, and `LYZR_EXPLAINER_AGENT_ID` as sensitive gateway variables. `ANTHROPIC_API_KEY`, if set, takes precedence. Keep the agents private; the explanations and extracted fields go through the existing checks.

Sign into the deployed rehearsal workbench. Upload one **generated** photo to the bill reader, then ask one Hindi or Kannada question in Ask Kosh using generated figures. Inspect the bill response's `ai.provider` and the Ask Kosh response's `provider`. Both must report `lyzr` and the bill fields and grounded explanation must agree with the fixtures. `grok` or `groq` records an actual fallback; a rules answer omits the provider. A configured agent ID alone is not evidence of a live Lyzr result. The `agent_response` envelope is documented in [Lyzr's multimodal API](https://docs.lyzr.ai/agent-lab/agents/introduction).

## First live result (30 Nov 2026, Groq `openai/gpt-oss-120b`, not Claude)

Run through the Grok/OpenAI-compatible adapter against Groq's endpoint (`XAI_BASE_URL=https://api.groq.com/openai/v1`), all 33 synthetic cases:

- 32 of 33 cases passed. Ledger suggestion 25/25; typed-sentence head 24/25; supplier-bill text fields 8/8 on every field (name, GSTIN, number, date, taxable, rate, total).
- The one miss (N06, "Bought receipt books and printer paper for Rs 640 cash") was filed as `Purchases` instead of `Printing and Stationery`. The classifier downstream re-validates heads, so a wrong head still needs a person to confirm.
- 58 requests, about 23.7k input and 6.5k output tokens. Free-tier rate limits needed retry with backoff.
- Synthetic cases written by us, one run, text only. No photos, no Claude, no real shopkeeper wording. It shows the pipeline works with a hosted model; it is not an accuracy claim for production. Claude has still not been run.

## Bill photos on Lyzr (10 Dec 2026, Lyzr Studio agent, Claude Sonnet 5.5, synthetic photos)

The same 40 generated bills as the Groq baseline below (`make_sample_bills.py --count 40 --seed 2026`), read by the private "Kosh Invoice Extractor" agent in Lyzr Studio through the gateway's own adapter (`lyzr_client.py`) with no fallback, so any Lyzr failure would count as a request error:

    python scripts/bill_accuracy.py --dir bills_synthetic --provider lyzr --pause 1 --source "synthetic rendered photos (seed 2026)"

The first live run found that the adapter sent the photo under the wrong form field: Lyzr's `/v3/assets/upload` requires `files` and answers `{"results": [{"asset_id": ...}]}`. Every photo had been rejected with HTTP 422 and silently answered by the Groq fallback. Both are fixed and covered by `tests/agents/test_lyzr_client.py`.

| Measure | Lyzr, 10 Dec |
|---|---|
| **Accepted and correct** (no question, every voucher field right) | **100.0%** (40/40) |
| Needs review | 0.0% |
| **Silent errors** | **0.0%** |
| Request errors | 0 |
| Rate taken from the printed total by code | 30 bills |

Field accuracy as read by the model: supplier name, GSTIN, invoice number, date, taxable value and printed total 100% each; rate 25%. The agent followed the prompt's "never compute" rule: on the 30 printed, thermal and hard bills that show only CGST and SGST it left the rate empty (or gave the CGST half) instead of adding them up. The first scoring sent those 20 empty-rate bills to review (50% accepted). `bill_to_draft` now fills an empty rate only when the printed total proves exactly **one** non-zero GST slab within Rs 1, and flags the draft `RATE_FROM_CGST_SGST` so the owner sees it; no total, a zero-GST total or a total matching no slab still asks a person (`test_a_missing_rate_is_taken_only_from_a_single_slab_the_printed_total_proves`). The same 40 readings were re-judged with `--rescore`, no new model calls. Each call took about 5 to 7 seconds; the smoke tests and this run together used about 5 of the 120 monthly Lyzr credits (119.97 to 115.02).

These images are cleaner than phone photos of paper. Real shop bills: [bill test kit](BILL_TEST_KIT.md).

## Public sample invoices on Lyzr (10 Dec 2026, Lyzr Studio agent, Claude Sonnet 5.5)

Ten invoice images published as format samples by billing-software and tax-help sites ([SleekBill](https://sleekbill.in/gst-invoice-format/) 8, [EZTax](https://eztax.in/gst/how-a-perfect-gst-tax-invoice-should-look) 1, [IndiaFilings](https://www.indiafilings.com/learn/gst-invoice) 1), read through the gateway's Lyzr adapter with no fallback. They are real software layouts made by other people (A4, A5, A6, a 58 mm thermal receipt, one with annotation bubbles over it), but their figures are demo data, so **this is not a shop-photo measurement**. The images and `truth.csv` stay in the gitignored `bills/web_samples/`; the truth sheet was typed from the images before the run. Eight of the ten mix several GST rates on one bill (0, 3, 5, 12 and 18%), which a single-rate draft cannot hold, so the correct result for them is "needs review".

| Measure | Result |
|---|---|
| **Silent errors** (accepted with a wrong field) | **0 of 10** |
| Accepted and correct | 1 of 10 (the one valid single-rate bill) |
| Needs review | 9 of 10 |
| Request errors | 0 |

Field accuracy as read by the model: supplier name, GSTIN, invoice number, date and printed total 100%; taxable value 50%; rate 60%.

Why each bill went to review:

- **4 mixed-rate bills, model read only the first line** (for example taxable 400.00 at 12% on a 968.00 bill). The printed-total check flagged every one `TOTAL_MISMATCH` before a draft could be staged. This is the main finding: the model makes the mistake a hurried clerk would, and the code catches it.
- **4 mixed-rate bills, model left the rate empty** and the app asked a person for the taxable value and rate.
- **1 single-rate bill with a malformed GSTIN.** The IndiaFilings sample prints a 14-character GSTIN; the model copied it exactly and the checksum check flagged `GSTIN_INVALID`.
- The other single-rate bill (IGST 18%, 1,00,000.00 + 18,000.00) was read fully correctly and accepted.

    python scripts/bill_accuracy.py --dir bills/web_samples --provider lyzr --pause 1 --source "public sample GST invoices from the web (SleekBill, EZTax, IndiaFilings), not shop photos"

## Bill-photo baseline (2 Dec 2026, Groq `qwen/qwen3.8-27b`, synthetic photos)

`scripts/bill_accuracy.py` on 40 rendered bill images from `scripts/make_sample_bills.py` (seed 2026: 10 printed, 10 thermal, 10 handwritten, 10 hard). Each photo goes through the production path: `extract_bill`, then `bill_to_draft`. The bills are synthetic and cleaner than phone photos of paper, so treat this as a baseline, not a real-world accuracy claim. Real pilot bills: see [the bill test kit](BILL_TEST_KIT.md).

**Run 1 (before the fix).** All fields right 22.5%, needs review 80.0%, **silent errors 0.0%**, request errors 0.

| Field | Accuracy |
|---|---|
| supplier_name | 100.0% |
| supplier_gstin | 72.5% |
| invoice_no | 100.0% |
| invoice_date | 100.0% |
| taxable | 92.5% |
| rate | 25.0% |
| total_amount | 92.5% |

What it showed:

- Every misread bill was caught. The GSTIN checksum caught all 11 wrong GSTINs, and the printed-total check caught every wrong rate. No bill would have gone into the books with a wrong field.
- On 27 of 40 bills (18 of the 20 printed and thermal bills, and 9 of the 10 hard ones) the model copied the CGST rate (9, 2.5, 14 or 6) instead of the total GST rate. Indian intra-state bills print CGST and SGST separately, so this would send most real bills to review.
- Three bills came back with no rate at all, two of them with a broken total (`}`). All three were sent to review.
- Dates printed as DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY and "03 Nov 2026" were all converted to ISO correctly (100%).

**The fix.** `bill_to_draft` now doubles a rate that is half a GST slab **only when the printed total proves the doubled rate** (within Rs 1), and marks the draft `RATE_FROM_CGST_SGST` so the owner sees it. The model still computes nothing. A 9% reading with a total that matches 9% is not changed; it becomes a question, because 9% is not a GST slab.

**Run 1 re-scored with the fix.** Everything after `extract_bill` is deterministic, so the same 40 model readings were re-judged with `--rescore` (no new model calls):

| Measure | Before the fix | After the fix |
|---|---|---|
| **Accepted and correct** (no question, every voucher field right) | 20.0% | **62.5%** |
| Needs review (the app asks a person) | 80.0% | 37.5% |
| **Silent errors** (accepted with a wrong field) | 0.0% | **0.0%** |
| Rate corrected by code, proved by the printed total | 0 bills | 26 bills |

By kind after the fix (needs review): printed 4/10, thermal 5/10, handwritten 3/10, hard 3/10. The remaining reviews are wrong GSTINs (caught by the checksum), misread amounts (caught by the printed total) and three missing rates.

A fresh live rerun on 2 Dec hit Groq's free-tier limit (HTTP 429) after 16 bills and was stopped. The script now leaves failed requests out of every percentage and reports them separately.

On 4 Dec, the public Tally invoice endpoint returned HTTP 502 for a generated photo. A direct Groq call with an image and the text model `openai/gpt-oss-120b` returned HTTP 400. With the Groq adapter routing image requests to `qwen/qwen3.8-27b`, the local invoice endpoint returned a balanced draft with no questions for generated bill `S004.png`. Verify that photo on the hosted endpoint after deployment.
