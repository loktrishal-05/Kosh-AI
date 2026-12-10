# Operations guide

This guide covers database migrations, rollback and backup procedures, HTTP security headers, and automated uptime monitoring for Kosh AI.

## Database migrations (`scripts/migrate.py`)

`scripts/migrate.py` applies SQL files from [`infra/migrations/`](../infra/migrations/) in lexical filename order and tracks applied checksums in `schema_migrations(filename text primary key, applied_at timestamptz default now(), checksum text)`.

It reads the owner connection string from `DATABASE_URL_UNPOOLED` first, then `DATABASE_URL` (never from `TAXSETU_APP_PASSWORD` / `taxsetu_app`, and it never prints the connection URL).

### One-time GitHub Actions secret setup

Before running [`.github/workflows/migrate.yml`](../.github/workflows/migrate.yml):

1. Open your Neon console and copy the **direct / unpooled** owner Postgres URL (not the `-pooler` connection string, and not the restricted `taxsetu_app` role).
2. In your GitHub repository, go to **Settings → Secrets and variables → Actions → New repository secret**.
3. Create a repository secret named `DATABASE_URL_UNPOOLED` with that unpooled owner connection string.

`.github/workflows/migrate.yml` is configured with `workflow_dispatch` only (no automatic `push` or `pull_request` trigger), so migrations only run when you explicitly dispatch the workflow.

### Baseline production once

Production Neon was previously migrated by hand through `0008_users.sql`. Record those existing migrations once without re-running their SQL:

```bash
export DATABASE_URL_UNPOOLED="postgresql://..."
python scripts/migrate.py --baseline 0008_users.sql
```

Or run the **migrate** workflow manually in GitHub Actions (**Actions → migrate → Run workflow**) with `baseline` set to `0008_users.sql` (optionally check `dry_run` first to preview).

Verify the recorded state afterward:

```bash
python scripts/migrate.py --status
```

### Applying pending migrations

Preview pending files without modifying the database:

```bash
python scripts/migrate.py --dry-run
```

Apply all pending migrations locally:

```bash
python scripts/migrate.py
```

Or dispatch `.github/workflows/migrate.yml` in GitHub Actions with `baseline` left blank and `dry_run` unchecked.

### Adding a new migration

1. Add a file under [`infra/migrations/`](../infra/migrations/) with the next numeric prefix so lexical order matches execution order (for example, `0009_<short_description>.sql` after `0008_users.sql`).
2. For any new tenant-owned table, follow the repository's row-level security pattern: enable and `FORCE ROW LEVEL SECURITY`, define the `tenant_isolation` policy on `nullif(current_setting('app.tenant_id', true), '')::uuid`, and grant only the required privileges to `taxsetu_app`.
3. Note that `scripts/migrate.py` executes each file whole inside a single transaction and strips a standalone leading `BEGIN;` and trailing `COMMIT;` if present (`DO $$ BEGIN ... END $$;` blocks are preserved).
4. **Never edit an already-applied migration file.** `migrate.py` checks SHA-256 checksums of all previously applied files and aborts if any checksum differs from `schema_migrations`.

### Rollback policy

Migrations are **forward-only**:

- Do not edit or delete an already-applied file in `infra/migrations/`, and do not manually remove rows from `schema_migrations`.
- To undo or adjust a previous migration, create a new forward migration (for example `0010_<revert_or_fix>.sql`) and apply it normally.
- If a pending migration fails during execution, its single Postgres transaction rolls back automatically and nothing is recorded in `schema_migrations`.

### Backups and Neon point-in-time restore

Neon supports point-in-time restore (instant branch/history restore) from the Neon console:

1. Open your Kosh AI project in the **Neon Console**.
2. Go to **Branches** (or the **Restore** page on your production branch) and use **Time Travel** / **Restore** to inspect or restore the database state to an earlier timestamp within your project's configured history retention window.
3. Prefer restoring into a new branch first to inspect data before replacing or promoting the production branch.

*(History retention length depends on your Neon project plan; verify the available restore window directly in the Neon Console.)*

---

## Workspace store

Apply [`0009_workspace_docs.sql`](../infra/migrations/0009_workspace_docs.sql) once to Neon as the table owner before deploying the workspace API. The production API uses the tenant-scoped `taxsetu_app` role. Local instances without Postgres use memory.

The API is available to signed-in OWNER, CA, and CLERK users. It accepts `import_run`, `notice`, `cash_scenario`, and `msme_invoice` as kinds. Document IDs must match `[A-Za-z0-9._:-]{1,64}`.

- `GET /api/v1/workspace/{kind}` returns `{"docs":[...]}` with up to 100 entries, newest update first. Each entry has `doc_id`, `updated_at`, and `size_bytes`.
- `GET /api/v1/workspace/{kind}/{doc_id}` returns `doc_id`, `kind`, `updated_at`, and `data`, or 404 when missing.
- `PUT /api/v1/workspace/{kind}/{doc_id}` upserts `{"data": {...}}` and returns `doc_id`, `updated_at`, and `size_bytes`. The size is measured as compact UTF-8 JSON. Data above 2,097,152 bytes returns 413. Invalid inputs return 422. A tenant with 100 documents of a kind can update existing documents. New documents of that kind return 409.
- `DELETE /api/v1/workspace/{kind}/{doc_id}` returns 204, including when the document is already missing.

Save and delete audit events record the kind and document ID with the standard audit fields.

## Isolated pilot preview

Use separate preview deployments for both the gateway and workbench. Set the workbench's Preview `TAXSETU_API` to the pilot gateway, using a stable alias. Give the gateway a dedicated database or isolated database branch with no production or demo records copied into it. Apply the migrations and provision individual pilot accounts with the admin tool routes in [AUTH.md](AUTH.md). Set `TAXSETU_PILOT=1` on the pilot gateway, use separate signing and admin secrets, and leave `TAXSETU_DEMO_LOGIN` and `TAXSETU_WA_LIVE` unset. Pilot mode rejects shared demo accounts and existing shared-demo bearer tokens even if demo login was accidentally enabled. Store credentials as sensitive environment values.

Before using consented bill data, verify that the preview's `/api/v1/auth/demo-info` returns `{"enabled":false}`, pilot sign-in works, and a generated book saved in the preview is not visible from the demo. If the gateway preview has Vercel deployment protection, verify that the workbench rewrite can reach it using the host's server-side deployment protection configuration. Never put a bypass secret in a public URL or a `NEXT_PUBLIC_` variable.

## Request budgets

Apply migration [`0011_request_budgets.sql`](../infra/migrations/0011_request_budgets.sql) to share hourly limits across gateway instances. The authenticated Ask Kosh model path allows 30 attempts per tenant per UTC hour; local rules-only answers do not consume that budget. Live WhatsApp allows 20 new signed owner-photo attempts per tenant per UTC hour. Duplicate deliveries and button replies do not use the photo budget. The workbench bill reader (`/api/v1/tally/invoice`) allows 30 paid reads per tenant per UTC hour, and AI help on typed entries and bank statements (`/api/v1/tally/entry`, `/api/v1/tally/bank-statement`) shares 60 paid calls. Rules-only answers and the on-server model are not counted. Both return HTTP 429 with `Retry-After` when full. A gateway without Postgres or with the migration still pending applies the same limits per instance.

The mobile Lighthouse workflow records three runs per route and publishes the representative scores and reports on PRs. The hourly uptime workflow assigns an incident to the repo owner on failure and reuses the open incident until it is closed.

## Security headers

### Workbench (`apps/ca-workbench-web/next.config.ts`)

Every route (`/:path*`) sets:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY` (the deck at `public/deck/slides.html` uses static screenshots only and does not embed the app)
- `Permissions-Policy: microphone=(self), camera=(), geolocation=(), payment=(), usb=()` (allows same-origin microphone access for Ask Kosh speech input while denying other hardware/sensor permissions)
- `Strict-Transport-Security: max-age=63072000; includeSubDomains`
- `Cross-Origin-Opener-Policy: same-origin`
- `Content-Security-Policy`:
  ```text
  default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
  ```

- `next/font/google` self-hosts the workbench fonts under `/_next/static/`, and `/api/...` calls proxy through Next.js rewrites on the same origin, so `font-src 'self'` and `connect-src 'self'` cover them.
- Next.js hydration scripts and inline styles rely on `'unsafe-inline'`. Per-request nonces would require rendering the currently static pages dynamically. `'unsafe-eval'` is allowed only in `next dev`.

### FastAPI gateway (`apps/api-gateway/taxsetu_api/security_headers.py`)

`SecurityHeadersMiddleware` sets on all HTTP responses:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains`
- `Cache-Control: no-store` **only** on `/api/` requests that carry a non-empty `Authorization` header, so authenticated tenant data is not cached while public sandbox GET routes keep their default caching semantics.

---

## Uptime monitoring (`scripts/uptime_check.py`)

`.github/workflows/uptime.yml` runs `python scripts/uptime_check.py` every hour (`cron: "0 * * * *"`) and via manual `workflow_dispatch`. It requires no secrets or sign-in and verifies:

- `GET https://taxsetu-ai.vercel.app/health` returns `200` with `ok: true`, `store: "postgres"`, and `bypass_rls: false`.
- Public workbench pages (`/welcome`, `/signin`, `/signup`, `/deck/slides.html`) return `200`.
- `GET https://taxsetu-ai.vercel.app/api/v1/books` without credentials refuses with `401` or `403`.

Any failure exits `1` and fails the GitHub Actions run so GitHub notifies the repository owner.

---

## Browser end-to-end test (`scripts/e2e_browser.mjs`)

`scripts/e2e_browser.mjs` drives headless Chrome over the Chrome DevTools Protocol using Node 22+ built-ins only (no npm dependencies) and runs nightly plus on manual `workflow_dispatch` via [`.github/workflows/e2e.yml`](../.github/workflows/e2e.yml).

### Running locally

```bash
node scripts/e2e_browser.mjs
```

Environment variables (also available as CLI flags `--base-url`, `--api-url`, `--chrome-path`, and `--report`):

- `BASE_URL`: workbench URL (default `https://taxsetu-workbench.vercel.app`)
- `API_URL`: FastAPI gateway URL (default `https://taxsetu-ai.vercel.app`)
- `CHROME_PATH`: optional path to Chrome or Chromium; when unset, the script checks standard Windows, macOS, and Linux locations and adds `--no-sandbox` on Linux
- `E2E_REPORT_PATH`: output path for the JSON report (default `e2e-report.json` in the current directory)

### What it covers

1. Public routes (`/welcome`, `/signin`, `/privacy`, `/terms`) render visible `h1` headings with no disallowed console errors.
2. Demo admin sign-in reaches `/`, renders 24 `nav.side-nav a.side-link` entries in `#app-sidebar`, and displays `Demo Admin`.
3. Clicking through all 24 sidebar destinations updates `main h1` and keeps `aria-current="page"` on the matching link while recording per-route navigation timings.
4. `/import` loads the bundled sample files, runs reconciliation to `/reconcile`, verifies the sample counts (`33` exact, `1` near match, `2` differences, `4` missing in 2B, `3` only in GSTR-2B), and confirms `Download results CSV` is present.
5. Ask Kosh on `/compliance/calendar` answers the first suggested chip with a `Figures used` line and closes on `Escape`.
6. `/owner` switches between Hindi (Devanagari), Kannada (affecting both the heading and sidebar labels), and back to English.
7. At a `411×891` mobile viewport, `.mobilebar-menu` opens `#app-sidebar[data-open="true"]`, `Escape` closes it, and all 24 routes stay free of horizontal overflow (`scrollWidth <= innerWidth + 1`).
8. `/audit` shows `Chain status` as `Verified` before and after clicking `Verify chain now`.
9. Unbrowsered Node `fetch` checks verify `GET /health` (`ok: true`, `store: "postgres"`, `bypass_rls: false`), demo login when enabled, `401`/`403` refusal on unauthenticated `GET /api/v1/books`, and `x-content-type-options: nosniff` on the workbench home response.

### What skipping means

When `GET ${API_URL}/api/v1/auth/demo-info` returns `enabled: false` (for example, once `TAXSETU_DEMO_LOGIN` is turned off in a real deployment), scenarios 2–8 and the demo login check in scenario 9 are recorded as `SKIPPED` instead of failing. The suite still runs scenarios 1 and 9 and exits `0` only if all non-skipped checks pass. Each scenario is capped at 90 seconds and writes its timing, status, detail, and any disallowed console errors to `e2e-report.json`.
