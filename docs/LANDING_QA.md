# Landing page quality record

The public landing page is `/welcome` (`apps/ca-workbench-web/components/landing`). Design rules: [DESIGN.md](DESIGN.md).

## Current build (10 Dec 2026)

**Structure.** A full-width navbar with brand, section links, language switch, sign-in and demo button; a single Menu button under 960 px. Hero with the headline beside a 9-second film. Then the statement, the CA's client queue, what the agents do, the eight-step flow, measured proof figures, and a closing call to action. Every section starts on the same left edge as the navbar brand (checked in the browser at 1858 px wide).

**Film.** One H.264 file, 1.7 MB, `preload="auto"`, muted and inline, with a Pause/Play button. The three story captions under it follow the film. It is replaced by its last frame under `prefers-reduced-motion`, Data Saver or a 2G/3G connection. The earlier build drew 220 WebP frames (8.9 MB, 220 requests) onto a canvas from scroll position with GSAP and Lenis; both libraries are removed.

**Size.** `next build`: `/welcome` 9.15 kB page JavaScript, 116 kB first load.

**Lighthouse (v13, mobile, local dev server):** accessibility 100, best practices 100, SEO 100, 0 failed audits. Same result on `/owner`. Performance needs a production build on a fixed runner; the PR workflow (`.github/workflows/lighthouse.yml`) reports it.

**Whole-site sweep.** Headless Chrome visited all 31 routes at 1440 px and 390 px after signing in with the demo account, and checked each for horizontal overflow, clipped elements, exactly one `h1`, a `main` landmark, unnamed controls, tap targets under 24 px, visible error alerts and console errors. All pass.

## Not yet done

- Screen reader pass with VoiceOver, TalkBack and NVDA.
- A physical low-cost Android phone on a throttled network.
- Native-speaker review of the Hindi and Kannada text ([I18N_REVIEW.md](I18N_REVIEW.md)).
