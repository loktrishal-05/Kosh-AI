# Business case (hypotheses to test in the pilot)

Kosh AI is a prototype. Nothing below is traction or revenue. Prices are hypotheses that the pilot ([PILOT_PLAN.md](PILOT_PLAN.md)) tests by asking owners and CAs to choose between them. Competitor prices were checked on 2 Dec 2026 from vendor pages and review sites; several sources disagree, so the ranges are shown with the source, and they should be re-checked on the vendor's own page before they go on a slide.

## Who pays

| User | What they get | Who pays |
|---|---|---|
| Shop owner (micro-enterprise) | Photograph a bill, approve it in their language, hear what is due | Free. The owner is how data gets in, not the buyer. |
| CA or accounting firm | One exception queue across clients, 2B reconciliation, bill drafts that arrive already checked, Tally posting with approval | **Pays per active client per month** |

Why the CA: the CA already does this work for many micro-businesses, already bills them, and feels the cost of chasing bills and suppliers. One CA brings 30 to 200 owners. Selling to owners one by one is slow and expensive.

## Pricing hypotheses (to test, not decided)

| Option | Price | For a CA with 50 active clients |
|---|---|---|
| A | ₹49 per active client per month | ₹2,450 a month |
| B | ₹99 per active client per month | ₹4,950 a month |
| C | ₹2,999 a month flat, up to 50 clients | ₹2,999 a month |

"Active" means at least one bill or reconciliation that month, so a CA pays nothing for dormant clients. The pilot asks each CA and owner which option they would choose (the `price_choice` column in the measurement sheet). Report the choices as counts.

## Competitors

| Product | What it does well | Published price (2 Dec 2026) | What it does not do that Kosh does |
|---|---|---|---|
| **TallyPrime** | The books most CAs already use | Silver: ₹22,500 + GST one-time (includes one year of updates), or ₹750 a month rental ([Tally](https://tallysolutions.com/buy-tally)) | No phone bill capture by the owner, no multi-client exception queue. Kosh **posts into Tally** rather than replacing it. |
| **Zoho Books** | Cloud accounting with GST | Standard about ₹749 to ₹899 per organisation per month billed yearly, before GST (sources differ: [Zoho India pricing](https://www.zoho.com/in/books/pricing/), [Patron Accounting](https://www.patronaccounting.com/tools/zoho-books-pricing-calculator)) | Per-business, not built around a CA's queue of many micro-clients. English-first. |
| **ClearTax GST** | GST filing and 2B reconciliation at scale | Quote on request ([ProductGrowth](https://productgrowth.in/tools/payments/cleartax/), [Mysa](https://www.mysa.io/blogs/gst-reconciliation-software)) | Aimed at larger filers and firms; no owner-side capture in Hindi/Kannada; no notebook-to-books conversion. |
| **Vyapar / myBillBook** | Billing and invoicing for small shops | Vyapar from about ₹399 to ₹3,399 a year depending on plan; myBillBook about ₹3,490 to ₹3,990 a year (sources differ: [Capterra](https://www.capterra.com/p/180579/Vyapar/pricing/), [myBillBook](https://mybillbook.in/s/mybillbook-vs-vyapar/)) | Sales-side billing; they do not check purchase bills against GSTR-2B or prepare work for a CA. |
| **Khatabook** | Free credit ledger for shops | Free with paid extras ([comparison](https://accountune.com/vyapar-vs-accountune-vs-mybillbook)) | A ledger, not GST compliance. |
| **CA-side GST tools** (e.g. GST Copilot, Suvit) | Reconciliation and automation for CA firms | GST Copilot Professional ₹1,499 a month flat ([Capterra](https://www.capterra.com/p/10042968/TaxCopilot/)); Suvit about ₹20,000 a year ([Mysa](https://www.mysa.io/blogs/gst-reconciliation-software)) | Start from data the CA already has; the owner is not in the loop, so missing bills stay missing. |

## What only Kosh does (the slide)

1. **The owner and the CA in one loop.** The owner photographs a bill in their own language; the CA sees it already checked in a multi-client queue.
2. **Agents prepare, people approve.** Agents have no filing tool at all. Every post or filing needs a person's approval bound to the SHA-256 of the exact draft. No misread bill reached the books in our photo baseline (0 silent errors in 40 synthetic bills; see [LIVE_CLAUDE.md](LIVE_CLAUDE.md)).
3. **Notebook to double-entry books**, matched ledger by ledger against real TallyPrime with 0 mismatches.
4. **Works with Tally instead of replacing it**, so the CA does not have to switch.
5. **English, Hindi and Kannada with read-aloud** for the owner.

## Risks we should say out loud

- GST data access needs a licensed GSP partner; filing stays with the owner or CA.
- Bill-photo accuracy on real bills is not measured yet (pilot in progress).
- Price sensitivity of micro-businesses is high; that is why the CA pays and the owner is free.
- Hindi and Kannada text still needs native review.
