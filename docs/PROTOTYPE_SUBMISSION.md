# Tech4Bharat prototype submission

**Kosh AI · Problem 3.1 · MSME Finance and Compliance**

Kosh AI reads supplier bill photos, checks the invoice fields and GST calculations, and prepares purchase drafts for review. CAs can reconcile purchases against GSTR-2B and draft supplier reminders. The owner approves a specific Tally batch content hash. The filing demo uses a simulated portal with an OTP bound to the draft.

## What to submit

- [Live workbench](https://taxsetu-workbench.vercel.app) and [source repository](https://github.com/loktrishal-05/Kosh-AI)
- `Kosh-AI-Tech4Bharat.pptx` from the submission package. Its final slide links to the narrated demo and application screenshots. The [web deck](../apps/ca-workbench-web/public/deck/slides.html), [demo script](DEMO_SCRIPT.md), [captioned offline video](assets/offline-demo.mp4), and [AI evaluation](LIVE_CLAUDE.md) provide supporting material.
- The release commit verified by CI and the production smoke check

## Evidence before the pilot

- The 2 December run sent 40 generated bill images to Groq `qwen/qwen3.8-27b`. After re-scoring with the updated checks, 25 produced correct drafts without review, 15 needed review, and zero wrong drafts passed the checks. [Run details](LIVE_CLAUDE.md#bill-photo-baseline-2-dec-2026-groq-qwenqwen38-27b-synthetic-photos)
- On 6 December, [CI for `c95ed2e` on `main`](https://github.com/loktrishal-05/Kosh-AI/actions/runs/47639170441) recorded 1,096 Python passes, six skips and 180 workbench passes. Type checking and the production build passed. The public production smoke test passed all 46 checks. An earlier hosted photo check after PR #23 returned a balanced draft and flagged a misread GSTIN on a generated bill.
- A separate production browser rehearsal passed all nine scenarios on 6 December, covering sign-in, navigation, GSTR-2B sample reconciliation, Ask Kosh, language switching, mobile layout, audit verification and API checks. All 24 workbench routes fit the 411-pixel mobile viewport without horizontal page overflow. The reconciliation sample produced 33 exact matches, one near match, two differences, four bills missing from GSTR-2B and three entries only in GSTR-2B.
- The captioned fallback shows the workbench running against an isolated local API with generated data. It replays a saved Groq reading through the bill checks, opens a supplier reminder draft, stages a Tally batch and verifies its approval. The final OTP screen is a saved capture of the simulated filing portal.
- The 5 December deck captures show local [sample reconciliation](../apps/ca-workbench-web/public/deck/reconciliation-sample.png) and the 360-pixel owner approval card rendered from a generated extraction fixture in [English](../apps/ca-workbench-web/public/deck/owner-approve-en.png), [Hindi](../apps/ca-workbench-web/public/deck/owner-approve-hi.png) and [Kannada](../apps/ca-workbench-web/public/deck/owner-approve-kn.png).
- Tests cover WhatsApp photo intake, Tally batch staging and operator-reviewed supplier template sends with a fake Graph API and Postgres. The shared demo prepares reminder drafts. A private rehearsal can send to a preconfigured test recipient after setup. A Meta test-phone walkthrough and template delivery remain pending. [WhatsApp rehearsal](WHATSAPP.md)
- Pilot timings, real-bill accuracy and native-speaker feedback are pending. Add observed counts and timings after the pilot. Include the test date, provider, model and numbers attempted, scored and failed alongside the real-bill accuracy rates. [Pilot plan](PILOT_PLAN.md) · [Bill test kit](BILL_TEST_KIT.md)

## Submit as team lead

The registered HackCulture dashboard showed the Prototype Development phase closing on 13 December 2026 at 11:59 p.m. IST when checked on 6 December. HackCulture allows the registered team leader to create and manage the entry. Submit the matching deck and evidence against the verified release commit, then retain the confirmation and commit SHA. [Official timeline](https://www.thegavshackathon.com/timeline) · [HackCulture event](https://hackculture.io/hackathons/tech4bharat-gavs-hackathon)
