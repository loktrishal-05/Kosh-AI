"""Every scope the code charges must be allowed by the newest request_budgets CHECK, or Postgres rejects the call with a 500."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_every_charged_budget_scope_is_allowed_by_the_database():
    used = set()
    for path in (ROOT / "apps/api-gateway/taxsetu_api").glob("*.py"):
        used |= set(re.findall(r"budget\.charge\([^,]+,\s*\"([a-z_]+)\"", path.read_text(encoding="utf-8")))
    allowed = None
    for path in sorted((ROOT / "infra/migrations").glob("*.sql")):      # the last migration that defines the CHECK wins
        for match in re.finditer(r"scope\s+IN\s*\(([^)]*)\)", path.read_text(encoding="utf-8"), re.I):
            allowed = set(re.findall(r"'([a-z_]+)'", match.group(1)))
    assert used and allowed is not None
    assert used <= allowed, f"charged but not allowed by the database: {sorted(used - allowed)}"
