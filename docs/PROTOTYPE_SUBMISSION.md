# Tech4Bharat prototype submission

**Kosh AI · Problem 3.1 · MSME Finance and Compliance**

Kosh AI reads supplier bill photos, checks the invoice fields and GST calculations, and prepares purchase drafts for review. CAs can reconcile purchases against GSTR-2B and draft supplier reminders. The owner approves a specific Tally batch content hash. The filing demo uses a simulated portal with an OTP bound to the draft.

## What to submit

- [Live app](https://kosh-ai-app.vercel.app) (one-click demo sign-in; the older taxsetu-workbench.vercel.app address still works) and [source repository](https://github.com/loktrishal-05/Kosh-AI)
- **Deck:** "Kosh AI - Tech4Bharat deck (light)" as `.pptx` and PDF, 16 slides in the app's light theme. Its cover and closing slides carry clickable **Video Explanation**, live-app, source and screenshot buttons. [Drive folder](https://drive.google.com/drive/folders/17mkFXdVpMKH2FFvFz7usmJUT_GprdBE3) (anyone with the link can view)
- **Video Explanation:** 69 seconds, light theme, eight scenes including the live WhatsApp run, narrated in an ElevenLabs Indian English voice with burned-in and soft captions. [Watch on Drive](https://drive.google.com/file/d/1jFVJILZfeErWSD826XTOSwktGoW7U7vf/view?usp=sharing) · [local copy](assets/video-explanation.mp4)
- Supporting material: [demo script](DEMO_SCRIPT.md), [AI evaluation](LIVE_CLAUDE.md), [WhatsApp run](WHATSAPP.md#live-phone-run-10-dec-2026), [language review](I18N_REVIEW.md)
- The release commit verified by CI and the production smoke check

## Evidence (10 December 2026)

- **AI in production:** bill reading and Ask Kosh (English, Hindi, Kannada) run on a Lyzr Studio agent (Claude Sonnet 5.5) on the hosted deployment, with Groq and rules as fallbacks.
- **Bill reading:** 40/40 generated bills accepted and correct; 10 public sample invoices with zero silent errors (the printed-total check caught all four first-line misreads); the live WhatsApp photo matched every figure. [Details](LIVE_CLAUDE.md)
- **WhatsApp:** on the Meta test number a bill photo came back as the checked card and Approve staged exactly one batch ([phone screenshots](assets/whatsapp-bill-card.png), [approve](assets/whatsapp-approve.png)). The webhook now points at the hosted gateway; the first hosted photo is pending.
- **Quality:** 1,111 Python tests and 180 workbench tests pass on `main`; all 46 production smoke checks pass.
- **Languages:** 16 Hindi and Kannada meaning errors fixed, and the 55 owner-screen lines in each language back-translated with their meaning intact. Native-speaker review is planned for the final.
- **Still for the final:** pilot timings with real shops and a CA firm, consented shop bills, native-speaker review, and Meta-approved supplier templates. [Pilot plan](PILOT_PLAN.md) · [Bill test kit](BILL_TEST_KIT.md)

## Submit as team lead

The registered HackCulture dashboard showed the Prototype Development phase closing on 15 December 2026 at 11:59 p.m. IST when checked on 10 December (it read 13 December on 6 December). HackCulture allows the registered team leader to create and manage the entry. Submit the matching deck and evidence against the verified release commit, then retain the confirmation and commit SHA. [Official timeline](https://www.thegavshackathon.com/timeline) · [HackCulture event](https://hackculture.io/hackathons/tech4bharat-gavs-hackathon)
