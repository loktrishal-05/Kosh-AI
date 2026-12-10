# Kosh AI workbench (Next.js)

The web front end of Kosh AI: the public landing page, sign-in, the CA's client workbench and the owner's mobile view. Next.js 15, React 19, plain CSS, no UI library.

Requires Node 24+.

```sh
npm ci
npm run dev        # http://localhost:3000
npm test           # node:test, no test dependency
npm run typecheck  # strict TypeScript
npm run build
```

Browser requests go to same-origin `/api/...`. Next.js rewrites them to the gateway set in the server-side `TAXSETU_API` variable (default `https://taxsetu-ai.vercel.app`). Rebuild after changing it. For local work, point it at a gateway started from the repository root (see the main [README](../../README.md#quickstart)).

## Layout

| Path | What lives there |
|------|------------------|
| `app/` | One folder per route. Pages are thin; they render a component. |
| `components/` | Screens and shared UI: `app/` (shell, navigation, command palette), `landing/`, `auth/`, `owner/`, `books/`, `tally/`, `assistant/`. |
| `lib/` | Logic with no React in it: money in integer paise, GST deadlines, late fees, cash forecast, importers, API clients, and every translated string (`*Text.ts`). Each has a `*.test.ts` beside it. |
| `public/media/` | Hero film (`hero-film.mp4`, H.264, 1.7 MB) and its poster, plus the sign-in backdrops. |
| `public/deck/` | The presentation deck (`slides.html`) and its screenshots. |

## Routes

`/welcome` is the public landing page and `/signin` the entry to the workbench. After sign-in, the sidebar groups 24 destinations: clients and GSTR-2B matching, compliance (calendar, notices, MSME 45-day payments), cash (forecast, invoice discounting), Books from a notebook, the Tally Assistant, and insights (owner view, impact model, audit trail). `/owner/approve` is the owner's phone screen for approving one bill.

## Rules this code keeps

* **Nothing files or pays.** Every action that would change the books or a return is staged for a person's approval in the gateway; the browser never talks to Tally or a government portal.
* **Exact money.** Amounts are decimal strings or BigInt paise, never floats.
* **Three languages.** English, Hindi and Kannada strings live in `lib/*Text.ts`. Tests check that each language has the same keys. Hindi and Kannada await native review (`docs/I18N_REVIEW.md`).
* **Accessible by default.** Keyboard reachable, visible focus, 44 px targets, `prefers-reduced-motion` respected, and the hero film is skipped on Data Saver or 2G/3G connections.
