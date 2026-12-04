# Kosh AI Pilot Plan and Outreach

Team submission target is 14 December 2026. Pilot target completion is 13 December, and the final is on 27 December. The public timeline leaves the prototype submission deadline and requirements to be announced. [Tech4Bharat timeline](https://www.thegavshackathon.com/timeline)

Reference documents: [README](../README.md), [demo script](DEMO_SCRIPT.md), [bill test kit](BILL_TEST_KIT.md), [live check notes](LIVE_CLAUDE.md), [single-entry books](BOOKS.md), [Hindi and Kannada review](I18N_REVIEW.md), and [business case](BUSINESS.md).

## 1. Goal

Put Kosh AI in front of 2–3 real shops and 1 CA practice in Bangalore before 12 December 2026.
Measure real time spent, review questions raised, errors caught, GSTR-2B mismatches found, and willingness to pay.
Publish honest counts and findings, including failed or slow sessions, in this file, [live check notes](LIVE_CLAUDE.md), and the [hackathon deck](../apps/ca-workbench-web/public/deck/slides.html).

## 2. Who

### Shops (2–3 sites: `S1`, `S2`, `S3`)

- GST-registered micro shop in Bangalore (kirana, hardware, or textile).
- Receives 20 or more supplier purchase bills per month.
- Either sends bills to a CA or keeps a single-entry cash book or paper notebook (see [single-entry books](BOOKS.md)).
- Agrees to two 20-minute visits under the written consent and privacy rules in [bill test kit](BILL_TEST_KIT.md#consent-and-privacy).

### CA practice (1 site: `CA1`)

- Small CA or accounting practice in Bangalore handling 30 or more micro-business clients.
- Handles monthly purchase-bill entry, GSTR-2B reconciliation, and supplier follow-ups.
- Agrees to one 30-minute session testing Kosh AI with anonymised client data (only if agreed) or generated demo data.

## 3. Schedule (3 Dec – 13 Dec 2026)

| Dates | Stage | Sites / people | What happens |
|---|---|---|---|
| 3–4 Dec | Recruit | `S1`–`S3`, `CA1`, HI/KN reviewers | Send outreach messages (Section 8). Book visit times and assign site codes (`S1`, `S2`, `S3`, `CA1`). Send [Hindi and Kannada review](I18N_REVIEW.md) to native reviewers. |
| 5–8 Dec | Visit 1: baseline and bill collection | `S1`–`S3` (20 min each) | Obtain signed bill-photo consent ([consent template](BILL_TEST_KIT.md#consent-form-template-english)). Choose five bills from one month for timing on both visits, or use the full month if both visits can cover it. Mask personal details before photographing the separate benchmark sample into `bills/` per the [bill test kit](BILL_TEST_KIT.md). |
| 9–11 Dec | Visit 2: Kosh session | `S1`–`S3` (15–20 min each) | Run the 15-minute Visit 2 script (Section 6) on the shop's bills. Time Kosh AI on the same bill set, check raised questions, ask the 5 fixed questions and 3-price-point choice, and obtain quote/photo release if agreed (Section 7). |
| 10–11 Dec | CA session | `CA1` (30 min) | Run GSTR-2B reconciliation (`/import` and `/reconcile`, or `/clients/[id]`) using anonymised client files if agreed or demo data otherwise, review exceptions and Tally approvals (`/tally/approvals`), ask the 5 fixed questions and 3-price-point choice, and obtain quote/photo release if agreed. |
| 12–13 Dec | Write-up | Team | Run `scripts/bill_accuracy.py` on collected `bills/` and delete raw bill photos afterward per [bill test kit](BILL_TEST_KIT.md#consent-and-privacy). Record aggregate accuracy in [live check notes](LIVE_CLAUDE.md), add the `Pilot results` section to this file, add one pilot slide to [the deck](../apps/ca-workbench-web/public/deck/slides.html), and apply native-speaker edits from [Hindi and Kannada review](I18N_REVIEW.md). |

## 4. What we measure

Record every metric as an observed count, timing, or blank if not applicable. Do not estimate missing numbers.

1. **Minutes to process the same purchase bills (`minutes_current` vs `minutes_kosh`)**
   - Keep the tested bill IDs and return month in private notes. Start and stop both clocks at the steps below. Include time spent fixing drafts or reviewing holds and record how many bills completed each path. If time runs out, report the partial run and explain it in `notes`. Publish observed bill counts and timings for the set used.
   - **Visit 1 (`minutes_current`):** Start a stopwatch while the owner or staff demonstrates or enters those bills using their current method (notebook, spreadsheet, or sorting packet for their CA). Stop when the bills are logged or ready to hand off. If the owner hands raw bills straight to a CA without recording them in-shop, time the sorting/hand-off step and note that in `notes`.
   - **Visit 2 (`minutes_kosh`):** Start a stopwatch after sign-in and **Tally → Setup**, when photographing or uploading the first bill into **Have a supplier bill?** on **Tally → Voucher entry**. Stop when every bill in that set has either been added via **Add to my batch** (and staged via **Stage for approval**) or reviewed and held because of a question.
2. **Bills sent back with a question, and whether each question was right (`questions_raised`, `questions_correct`)**
   - Count `questions_raised` as the number of bills in the session for which **Read this bill** returned one or more review questions or warning flags (for example `TOTAL_MISMATCH`, `GSTIN_INVALID`, `GSTIN_MISSING`, `INVOICE_NO_MISSING`, `TOTAL_UNREADABLE`, `ITC_BLOCKED_17_5`, `RATE_FROM_CGST_SGST`, `GST_ASSUMED_INTRASTATE`, or `NEEDS_REVIEW`).
   - Check each raised question against the paper bill during the session. Count `questions_correct` as the number of bills whose question or flag pointed to a real defect, missing field, or ambiguity on the paper bill. Note any silent error (a wrong field accepted with no question) in `notes` and in `bills/truth.csv` for the batch benchmark.
3. **GSTR-2B mismatches found (`mismatches_found`)**
   - In the `CA1` session, ask whether the CA wants to run **Overview → Import data** (`/import`) on one anonymised client purchase register CSV and detailed GSTR-2B JSON (with client name and personal identifiers removed). The `/import` page parses files in the browser tab and sends normalized invoice rows, buyer GSTIN, and return period to `POST /api/v1/gst/{gstin}/reconcile-2b`.
   - If the CA prefers not to use client files, click **Use sample files** on `/import` or open **Overview → Clients** (`/`) → `/clients/[id]` and click **Verify with server**.
   - Count `mismatches_found` as the total invoices flagged as `FUZZY` (near match), `MISMATCH` (tax or taxable difference), and `MISSING_2B` (missing in GSTR-2B). Record in `notes` whether the data was anonymised client data or demo data, and how many items the CA confirmed as real follow-ups.
4. **Errors caught that the owner or CA had missed (`errors_caught`)**
   - Count `errors_caught` only on participants' records when the owner or CA confirms Kosh AI surfaced an error they had missed (for example a bill total mismatch, an invalid GSTIN or an unspotted GSTR-2B difference). Use `0` for a measured session that caught none. Leave it blank for generated examples.
5. **Answers to the 5 fixed questions**
   Ask these exact five questions at the end of Visit 2 (`S1`–`S3`) and the CA session (`CA1`):
   1. **Would you use it?** "On a scale from 1 (definitely not) to 5 (definitely yes), how likely are you to use Kosh AI for your monthly bills and GST checks?" (Record `1`–`5` in `would_use(1-5)`.)
   2. **What confused you?** "Which screen, button, word, or flag confused you or slowed you down today?" (Write the exact point in `notes`.)
   3. **What would you pay?** Ask using the 3 price points in Question 6 below. (Record choice in `price_choice`.)
   4. **What is missing?** "What is the one thing missing that you would need before using Kosh AI on real monthly books?" (Record in `notes`.)
   5. **Would you recommend it?** "Would you recommend Kosh AI to another shop owner or CA you know — yes, no, or only after a change — and why?" (Record in `notes`.)
6. **Willingness to pay (3 price points from `docs/BUSINESS.md`)**
   - Read the 3 options from the [business case](BUSINESS.md) exactly as written (the CA pays; the owner is free):
     - **Option A:** ₹49 per active client per month.
     - **Option B:** ₹99 per active client per month.
     - **Option C:** ₹2,999 a month flat, up to 50 clients.
   - For a shop owner, ask instead: "Your CA would pay for this. Would you want your CA to use it for you?" and record `yes`, `no` or `only if` in `notes`.
   - Ask the CA to pick Option A, Option B, Option C, or `none` (would not pay). Record `A`, `B`, `C`, or `none` in `price_choice`, along with any condition in `notes`.

## 5. Measurement sheet

Copy this CSV into a private pilot tracking spreadsheet. Update one row per site, even if a visit is interrupted or skipped. Use site codes `S1`, `S2`, `S3`, and `CA1`. Keep participant names and contact information outside the measurement sheet. Leave cells blank until observed.

```csv
date,site_code,role,bills,minutes_current,minutes_kosh,questions_raised,questions_correct,errors_caught,mismatches_found,would_use(1-5),price_choice,notes
,S1,owner,,,,,,,,,,
,S2,owner,,,,,,,,,,
,S3,owner,,,,,,,,,,
,CA1,ca,,,,,,,,,,
```

Column guide:
- `date`: `YYYY-MM-DD`.
- `site_code`: `S1`, `S2`, `S3`, or `CA1`.
- `role`: `owner` or `ca`.
- `bills`: number of supplier bills tested in that session.
- `minutes_current`, `minutes_kosh`: stopwatch minutes (to one decimal place) on the same bill set.
- `questions_raised`, `questions_correct`, `errors_caught`, `mismatches_found`: integer counts.
- `would_use(1-5)`: integer `1` to `5`.
- `price_choice`: CA rows: `A`, `B`, `C`, or `none` from the [business case](BUSINESS.md). Owner rows: leave blank and write the owner's yes / no / only-if answer in `notes`.
- `notes`: plain summary of Q2/Q4/Q5 answers, data source (`anonymised` vs `demo`), and any failure or blocker.

## 6. Visit 2 session script (15 minutes)

Run this script on the live workbench (`https://taxsetu-workbench.vercel.app`) using the exact button labels from [the demo script](DEMO_SCRIPT.md). Note that **Stage for approval** stays disabled until a company name is set in **Tally → Setup** and **Connected** mode is active.

### Before starting the clock

- Open a fresh browser tab at `https://taxsetu-workbench.vercel.app`.
- Confirm the same five masked supplier bills from Visit 1 are ready and that the signed consent covers the hosted workbench and its model provider. Use generated examples if that consent is unavailable and record the session as a usability walkthrough. Have a stopwatch ready.

### Step 1 — Sign in and verify setup (0:00–1:30)

1. For consented shop bills, use a dedicated pilot test account. For generated bills, use **Demo admin: sign in with one click**.
2. In the left sidebar, open **Tally → Setup** (`/tally/setup`), confirm **Connected** is selected, and enter a test name (for example `Lakshmi Textiles` or `Pilot Shop S1`) in **Company name in Tally** so **Stage for approval** is enabled later.

### Step 2 — Photograph 5 bills with the bill reader (1:30–7:30)

1. Open **Tally → Voucher entry** (`/tally`) and scroll to **Have a supplier bill?**.
2. Start the stopwatch for `minutes_kosh`.
3. For each of the 5 supplier bills:
   - Take or select the photo under **Bill photo (JPG, PNG or WebP, up to 5 MB)**.
   - Click **Read this bill**.
   - Show the owner the extracted fields table (`Supplier`, `GSTIN - supplier’s GST identification number`, `Invoice no - bill number`, `Date`, `Taxable value - amount before GST`, `GST rate - tax percentage`, `Total`).

### Step 3 — Review questions and add to batch (7:30–10:30)

1. Read every returned question or flag (`TOTAL_MISMATCH`, `GSTIN_INVALID`, `GSTIN_MISSING`, `INVOICE_NO_MISSING`, `ITC_BLOCKED_17_5`, `RATE_FROM_CGST_SGST`, `NEEDS_REVIEW`) alongside the paper bill.
2. Ask the owner if each question matches the paper bill and record `questions_raised`, `questions_correct`, and `errors_caught`.
3. Show the balanced **Recorded lines** table (`Dr`/`Cr`). For each bill the owner confirms, click **Add to my batch**.
4. Stop the stopwatch once all 5 bills are processed and record `minutes_kosh`.

### Step 4 — Stage and approve (10:30–12:00)

1. Open **Tally → Approvals** (`/tally/approvals`) and go to the **Review and send** section.
2. Check the entry count and debit/credit balance, then click **Stage for approval**.
3. Under **Approval and delivery**, point to **Batch id** and **Content hash**, explain that nothing posts to Tally or files without the human's approval of that exact hash, and click **Approve** (or **Reject** if the owner prefers). Note that posting and filing in this session are simulated/test-only.

### Step 5 — Owner view in their language with read-aloud, then wrap up (12:00–15:00)

1. Open **Insights → Owner view** (`/owner`).
2. Tap **English**, **हिंदी**, or **ಕನ್ನಡ** to match the owner's preferred language.
3. Click **▶ Listen** (or **▶ सुनें** / **▶ ಕೇಳಿ**) on a card to play the read-aloud audio, then **■ Stop** (**■ रोकें** / **■ ನಿಲ್ಲಿಸಿ**). Mention that Hindi and Kannada text is a first draft awaiting native-speaker review.
4. Optional if time permits: click **Ask Kosh**, type `"How much GST is due?"`, click **Send**, and point to **Figures used** and **Listen**.
5. Ask the 5 fixed questions (Section 4) and complete the quote/photo release (Section 7) if the participant agrees.

If the network or bill reader returns an error during the visit, switch to the fallback steps in [the demo script](DEMO_SCRIPT.md#if-the-network-api-or-voice-fails) and record the failure honestly in `notes`.

## 7. Quote and photo release

For bill-photo consent and privacy rules, use the existing consent template in [bill test kit](BILL_TEST_KIT.md#consent-form-template-english); do not duplicate it here. Use the template below only for quoting feedback or photographing the participant.

*Note: Hindi and Kannada versions of this release should be prepared and checked by a native speaker before showing them to shop owners.*

```text
QUOTE AND PHOTO RELEASE (PILOT FEEDBACK)

Project: Kosh AI (GAVS Tech4Bharat prototype evaluation)
Site code (never publish real name): _______________   Date: _______________
Role label for publication (example: "Kirana owner, Bangalore"): _______________________________

1. Permission to quote by role only:
[ ] Yes  [ ] No — You may quote my feedback from this session in the Kosh AI hackathon presentation and evaluation report using only my role and city (never my name or shop/firm name).

2. Photos (separate written consent required for faces):
[ ] Yes  [ ] No — You may photograph my hands, desk, or screen (no face visible).
[ ] Yes  [ ] No — SEPARATE WRITTEN CONSENT FOR FACE PHOTO: You may take and show a photo that includes my face in the Kosh AI hackathon presentation.

Participant signature for face photo (required only if Yes above): _______________________

Participation is voluntary. You may withdraw permission before 14 December 2026 by contacting the team lead.

Participant signature: ___________________________   Date: _______________
Team interviewer signature: ______________________   Date: _______________
```

## 8. Outreach messages

*Note: These drafts are in English. A native speaker should prepare and check the Hindi and Kannada versions before sending them to shop owners.*

### 8a. WhatsApp message to a shop owner (two 20-minute visits)

```text
Namaskara [Owner name], this is [Your name] from the Kosh AI team in Bangalore. We are testing a free prototype that reads supplier purchase bills from phone photos, prepares entries for review and explains monthly GST status in English, Hindi or Kannada.

Could we visit your shop twice for 20 minutes each?
- Visit 1 (5–8 Dec): Watch how you currently record supplier bills and, with your signed consent, take phone photos of sample supplier bills from a recent month (we mask customer names and phone numbers first).
- Visit 2 (9–11 Dec): Let you try Kosh AI on 5 of those bills and get your honest feedback.

With your written permission, we send masked bill photos to the hosted services named in the consent form to read the bill fields. We delete our copies after checking the results and publish only combined figures. The pilot stops at draft review. Would [day/time] work for Visit 1? Thank you, [Your name] ([Phone number]).
```

### 8b. Email to a CA firm (one 30-minute session)

```text
Subject: 30-min feedback request: Kosh AI GST / Tally prototype for micro-business clients (Bangalore)

Hello [CA / Partner name],

I am part of a team in Bangalore building Kosh AI for the GAVS Tech4Bharat hackathon (MSME Finance and Compliance, prototype due 15 December 2026). Our goal is to cut manual purchase-bill sorting and GSTR-2B follow-up for small practices serving micro-businesses, while keeping a hard human-approval gate before anything reaches Tally or a portal.

Could we borrow 30 minutes of your time on 10 or 11 December (in person or on a call) to put the live CA workbench in front of you? During the session we would:
1. Run purchase-register vs GSTR-2B matching (exact, near-match, mismatch, missing in 2B, plus Rule 37 flags) — either on our built-in demo data or on one anonymised client CSV/JSON if you prefer.
2. Walk through bill-photo extraction and SHA-256-locked Tally batch approvals.
3. Ask five short questions on errors caught, what is missing, and realistic pricing.

Nothing in Kosh AI can file a return on the GST portal, and we will never publish your firm's or client's name. Would [date/time options] work for 30 minutes?

Thank you,
[Your name]
[Phone number] | [Email]
Live workbench preview: https://taxsetu-workbench.vercel.app
```

### 8c. Message to native Hindi and Kannada speakers (app text review)

Review instructions and the full comparison table live in [Hindi and Kannada review](I18N_REVIEW.md), exported from the workbench text files by [`scripts/export_i18n_review.mjs`](../scripts/export_i18n_review.mjs).

```text
Hi [Reviewer name],

We built Kosh AI, a GST and accounting assistant for small shopkeepers in India, and need a native [Hindi / Kannada] speaker to review our app text before we test it with real shop owners next week.

Could you review the [Hindi / Kannada] column in docs/I18N_REVIEW.md (generated by scripts/export_i18n_review.mjs)?
Please check:
- Does it sound polite and natural to a small shop owner talking about bills, ledgers, GST, and ITC?
- Are placeholders like {n} and {d} kept intact, with correct spelling, punctuation, and script?
- Start with the owner view and phone approval screen (`ownerText.ts` and `ownerApproval.ts`). Fill in the last two columns ("Reviewer verdict (OK / change)" and "Suggested wording") for the lines you check, or send back your notes by [10 Dec / date].

Link to the review file: https://github.com/loktrishal-05/Kosh-AI/blob/main/docs/I18N_REVIEW.md
Link to the live owner screen: https://taxsetu-workbench.vercel.app/owner
Link to the phone approval screen: https://taxsetu-workbench.vercel.app/owner/approve

Thank you so much for helping us get the wording right before shops see it.
[Your name]
```

### 8d. Emails for sandbox access — assigned to Cholan (issue #4)

Both emails below are for **Cholan (GitHub issue #4)** to send for non-production hackathon sandbox credentials.

#### Email to a GSP sandbox provider

```text
Subject: Sandbox API access request for MSME compliance hackathon prototype (Kosh AI / GAVS Tech4Bharat)

Hello [Provider / Developer Relations team],

I am Cholan, working on Kosh AI, a hackathon prototype for GAVS Tech4Bharat (Problem 3.1: MSME Finance and Compliance; prototype due 15 December 2026, final 27 December 2026). Kosh AI helps micro-enterprises prepare purchase books and GSTR-2B reconciliations while keeping human OTP approval mandatory.

We have already implemented a FastAPI GSP client (OTP session authentication and RETSAVE draft-saving only — no return filing calls) tested against our local GSTN protocol simulator, along with a sandbox check script (scripts/gsp_sandbox_check.py). We now want to verify our request/response headers, AES envelope, and payload shapes against a real GSP sandbox.

Could you grant us non-production sandbox credentials for hackathon evaluation? Specifically, we would need:
- Sandbox base URL and authentication / return API paths
- Client ID, Client Secret, and GSTN public key/certificate for the sandbox
- A test/sandbox GSTIN and portal username for OTP draft-save testing

We will not use production taxpayer data or live filing routes. Please let us know any developer onboarding form or terms we should complete.

Thank you,
Cholan
[Email] | [Phone number]
Repository: https://github.com/loktrishal-05/Kosh-AI
```

#### Email to an Account Aggregator sandbox provider (Setu or Finvu)

```text
Subject: Account Aggregator FIU sandbox access request for MSME hackathon prototype (Kosh AI)

Hello [Setu / Finvu Developer Support],

I am Cholan, part of the Kosh AI team building an MSME finance and compliance prototype for GAVS Tech4Bharat (Problem 3.1; prototype due 15 December 2026, final 27 December 2026).

Right now, small shop owners and their CAs export bank statements as CSV files by hand to classify payments into Tally and forecast 13-week cash shortfalls. In our prototype, we have a mocked Account Aggregator resource interface and bank-statement classifier, and we would like to test a real Account Aggregator sandbox consent flow to fetch sample bank statements as an FIU for our prototype.

Could you enable FIU sandbox access for our hackathon team on [Setu / Finvu] (sandbox API keys, sample consent handle, and test FIP bank data)? No live customer bank accounts or production funds will be touched.

Please let us know what registration details you need from us to activate sandbox credentials.

Thank you,
Cholan
[Email] | [Phone number]
Repository: https://github.com/loktrishal-05/Kosh-AI
```

## 9. How to report results

### Where numbers go

1. Copy the bill-photo aggregate figures into the [live check notes](LIVE_CLAUDE.md) and [README](../README.md), then update the status in the [bill test kit](BILL_TEST_KIT.md). Include the run date, provider, model and the numbers attempted, scored and failed.
2. On 12–13 December, add a `Pilot results` section here with observed timings and counts by site code, the data source for each session, response counts and approved role-only quotes. Keep raw notes and consent forms private.
3. **Hackathon deck (`apps/ca-workbench-web/public/deck/slides.html`):** Add one dedicated pilot slide in [the deck](../apps/ca-workbench-web/public/deck/slides.html) summarizing the observed counts, bill-photo benchmark summary, key blockers found, and approved role-only quotes. Keep the `/impact` slide explicitly labeled as a model, separate from measured pilot numbers.

### Reporting rules

- **Report every session, including bad ones.** If a visit failed, timed out, had slow manual fixes, or a participant refused or said they would not pay, include that row and explain why.
- **State small numbers as counts, never as percentages.** Write `"2 of 3 owners"` or `"1 of 1 CA"`, never `"66.7%"` or `"100%"` for 1–3 pilot sites. (Aggregate bill-photo rates over ~50 bills in `docs/LIVE_CLAUDE.md` must still include exact bill counts alongside them.)
- **Keep identity private.** Publish only site codes (`S1`, `S2`, `S3`, `CA1`) or role labels (such as `"kirana owner, Bangalore"`). Publish face photos only with separate signed written consent (Section 7).

## 10. Team lead handoff

- At each 15-minute stand-up, record booked and completed sessions, bill counts, Hindi and Kannada reviewer status, and any blocker that needs a teammate. Share willing reviewers' contacts privately with Harsha and send him the reviewed wording when it comes back.
- Before the 14 December team target, rehearse both [demo paths](DEMO_SCRIPT.md) with generated data. Check the deck after any Canva re-import, confirm the branch checks are green, and run the production smoke check after integration. Keep a local copy of the deck and fallback captures for the final.
- Use the [prototype submission draft](PROTOTYPE_SUBMISSION.md) to assemble the verified links and evidence. From the registered team leader account, check the actual deadline and required files, then save the submission confirmation with the submitted commit SHA. [HackCulture event page](https://hackculture.io/hackathons/tech4bharat-gavs-hackathon)
