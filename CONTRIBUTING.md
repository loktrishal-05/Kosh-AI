# Contributing

Thank you for helping. Kosh AI is a monorepo: a deterministic tax engine, MCP servers and agents in Python, a FastAPI gateway, and a Next.js workbench.

## Set up

Follow the [Quickstart](README.md#quickstart). In short:

```bash
python -m venv .venv && source .venv/bin/activate
pip install pytest httpx uvicorn fastapi "pydantic>=2" cryptography "psycopg[binary]" \
  -e packages/deterministic-tax-engine -e packages/mcp-servers -e packages/agents -e apps/api-gateway
pytest tests -q

cd apps/ca-workbench-web && npm ci && npm test && npm run typecheck && npm run build
```

## Rules that keep the product safe

1. **The language model never does arithmetic.** Tax, interest, TDS and totals live in `packages/deterministic-tax-engine`, which must not import any LLM code.
2. **Agents prepare; people approve.** Do not add a tool or route that files, pays or posts to Tally without the human approval gate.
3. **Money is `Decimal` (Python) or paise/decimal strings (TypeScript).** Never floats.
4. **Every user-facing string goes in English, Hindi and Kannada** (`apps/ca-workbench-web/lib/*Text.ts`). The tests check that the three have the same keys.
5. **No real personal data** in code, tests, fixtures or screenshots.

## Pull requests

* Branch from `main`, keep each PR to one change, and describe what a user would notice.
* Add or update a test for any change in behaviour. CI runs the Python suite against Postgres, plus the workbench tests, typecheck and build.
* New database changes go in a new numbered file in `infra/migrations/`; never edit an applied one.
* Write in plain English: short sentences, sentence case, active voice.

By contributing you agree that your work is released under the [MIT License](LICENSE) and that you will follow the [code of conduct](CODE_OF_CONDUCT.md).
