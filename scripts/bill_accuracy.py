"""Measure how well the production bill reader reads bill PHOTOS, the way the app uses it.

Each photo in --dir goes through the same path as POST /api/v1/tally/invoice: `ClaudeLlm.extract_bill` (Claude, or a Groq/xAI
model through the same prompts) and then `bill_to_draft`, which recomputes GST and checks the GSTIN checksum and the printed total.
A hand-typed `truth.csv` (see docs/BILL_TEST_KIT.md) says what each bill really shows. The report gives:
  * field accuracy  - per field, after light normalisation (case, spaces, commas, "Rs");
  * needs review    - bills the app sends back with a question or a warning flag (a person must look);
  * silent errors   - bills the app would accept WITHOUT any warning while a field that goes into the voucher is wrong.
Silent errors are the safety number: a needs-review bill costs a minute, a silent error reaches the books.

    .venv/Scripts/python scripts/bill_accuracy.py --dir bills --provider groq      # live (XAI_API_KEY + XAI_BASE_URL in .env)
    .venv/Scripts/python scripts/bill_accuracy.py --self-test                     # offline check of the scoring
Bills and reports stay in --dir, which must be gitignored: never commit real bills."""
import argparse
import csv
import json
import os
import re
import sys
import time
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
FIELDS = ("supplier_name", "supplier_gstin", "invoice_no", "invoice_date", "taxable", "rate", "total_amount")
VOUCHER_FIELDS = FIELDS[:-1]       # the printed total is only checked, it never goes into the voucher
REVIEW_FLAGS = {"TOTAL_MISMATCH", "TOTAL_UNREADABLE", "GSTIN_INVALID", "GSTIN_MISSING", "INVOICE_NO_MISSING"}
MEDIA = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
DEFAULT_MODELS = {"groq": "qwen/qwen3.8-27b", "claude": "claude-haiku-5-5", "grok": "grok-4"}


def _money(s: str):
    s = re.sub(r"(?i)rs\.?|inr|₹|,|\s", "", s or "")
    try:
        return Decimal(s).quantize(Decimal("0.01")) if s else None
    except InvalidOperation:
        return "?" + s


def norm(field: str, value: str):
    """What the app would treat as the same value. Dates must already be ISO: the app cannot use anything else."""
    v = " ".join(str(value or "").split())
    if not v:
        return None
    if field in ("taxable", "total_amount"):
        return _money(v)
    if field == "rate":
        m = _money(v.replace("%", ""))
        return m.normalize() if isinstance(m, Decimal) else m
    if field == "invoice_date":
        try:
            return date.fromisoformat(v)
        except ValueError:
            return "?" + v
    if field in ("supplier_gstin", "invoice_no"):
        return v.upper().replace(" ", "")
    return re.sub(r"[^\w ]", "", re.sub(r"(?i)^m/?s\.?\s*", "", v)).casefold().strip()      # names: ignore "M/s", punctuation, case


def judge(truth: dict, raw: dict, ctx) -> dict:
    """Score one bill: which fields match, and what the app would have done with this reading."""
    from taxsetu_api.tally_routes import bill_to_draft

    matches = {f: norm(f, raw.get(f, "")) == norm(f, truth.get(f, "")) for f in FIELDS}      # what the MODEL read
    out = bill_to_draft(raw, ctx) if raw else {"draft": None, "flags": [], "questions": ["nothing read"]}
    used = dict(raw)                                                                          # what the APP used after its checks
    if "RATE_FROM_CGST_SGST" in out.get("flags", []):
        used["rate"] = str(norm("rate", raw.get("rate", "")) * 2)
    flags = sorted(set(out.get("flags", [])) & REVIEW_FLAGS)
    review = out.get("draft") is None or bool(out.get("questions")) or bool(flags)
    wrong = [f for f in VOUCHER_FIELDS if norm(f, used.get(f, "")) != norm(f, truth.get(f, ""))]
    return {"matches": matches, "needs_review": review, "silent_error": not review and bool(wrong),
            "wrong_fields": wrong, "flags": flags, "app_flags": out.get("flags", []), "questions": out.get("questions", [])}


def summarize(all_results: list) -> dict:
    """Failed requests (rate limits, timeouts) say nothing about reading, so they are counted apart and left out of every rate."""
    results = [r for r in all_results if not r.get("error")]
    n = len(results)
    pct = lambda k: round(100 * k / n, 1) if n else 0.0
    fields = {f: sum(r["matches"][f] for r in results) for f in FIELDS}
    by_kind = {}
    for r in results:
        k = by_kind.setdefault(r.get("kind") or "unspecified", {"bills": 0, "all_fields_right": 0, "needs_review": 0, "silent_errors": 0})
        k["bills"] += 1
        k["all_fields_right"] += all(r["matches"].values())
        k["needs_review"] += r["needs_review"]
        k["silent_errors"] += r["silent_error"]
    return {"bills": n,
            "field_accuracy_pct": {f: pct(c) for f, c in fields.items()},
            "all_fields_right_pct": pct(sum(all(r["matches"].values()) for r in results)),
            "accepted_correct_pct": pct(sum(not r["needs_review"] and not r["silent_error"] for r in results)),
            "needs_review_pct": pct(sum(r["needs_review"] for r in results)),
            "silent_error_pct": pct(sum(r["silent_error"] for r in results)),
            "silent_error_bills": [r["file"] for r in results if r["silent_error"]],
            "request_errors": len(all_results) - n,
            "rate_fixed_by_code": sum("RATE_FROM_CGST_SGST" in r.get("app_flags", []) for r in results),
            "by_kind": by_kind}


def markdown(report: dict) -> str:
    s = report["summary"]
    rows = "\n".join(f"| {f} | {v}% |" for f, v in s["field_accuracy_pct"].items())
    kinds = "\n".join(f"| {k} | {v['bills']} | {v['all_fields_right']} | {v['needs_review']} | {v['silent_errors']} |" for k, v in s["by_kind"].items())
    return (f"# Bill-photo accuracy\n\n{report['date']} · model `{report['model']}` · {s['bills']} bills · source: {report['source']}\n\n"
            f"| Measure | Result |\n|---|---|\n| **Accepted and correct** (no question, every voucher field right) | **{s['accepted_correct_pct']}%** |\n"
            f"| Model read every field right | {s['all_fields_right_pct']}% |\n"
            f"| Needs review (app asks a person) | {s['needs_review_pct']}% |\n| **Silent errors** (accepted with a wrong field) | **{s['silent_error_pct']}%** |\n"
            f"| Rate corrected by code (CGST + SGST, proved by the printed total) | {s['rate_fixed_by_code']} bills |\n"
            f"| Request errors (left out of every rate above) | {s['request_errors']} |\n\n"
            f"Field accuracy is what the model read, before the app's checks.\n\n| Field | Accuracy |\n|---|---|\n{rows}\n\n"
            f"| Kind | Bills | All right | Needs review | Silent errors |\n|---|---|---|---|---|\n{kinds}\n")


def load_truth(folder: Path) -> list:
    with open(folder / "truth.csv", newline="", encoding="utf-8-sig") as fh:
        rows = [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in csv.DictReader(fh)]
    missing = [r["file"] for r in rows if not (folder / r["file"]).is_file()]
    if missing:
        raise SystemExit(f"truth.csv lists files that are not in {folder}: {', '.join(missing[:5])}")
    return rows


def make_llm(provider: str, model: str):
    from taxsetu_agents.claude_llm import ClaudeLlm

    if provider == "claude":
        import anthropic
        return ClaudeLlm(client=anthropic.Anthropic(max_retries=2, timeout=60.0), model=model)
    from taxsetu_agents.grok_client import grok_client
    client = grok_client()
    if client is None:
        raise SystemExit("Put XAI_API_KEY (and XAI_BASE_URL=https://api.groq.com/openai/v1 for Groq) in the .env at the repo root.")
    return ClaudeLlm(client=client, model=model)


def run(folder: Path, llm, model: str, source: str, limit: int | None = None, pause: float = 0.0) -> dict:
    from taxsetu_engine.tally_models import BookContext

    ctx = BookContext(company="Bill test", state_code="29")
    results = []
    for row in load_truth(folder)[:limit]:
        path = folder / row["file"]
        image = path.read_bytes()
        result = {"file": row["file"], "kind": row.get("kind", ""), "raw": {}, "error": None}
        if len(image) > 5_000_000:
            result["error"] = "photo larger than 5 MB (the app refuses it)"
        else:
            try:
                result["raw"] = llm.extract_bill("", image, MEDIA.get(path.suffix.lower(), "image/jpeg"))
            except Exception as exc:          # one failed call is a data point, not the end of the run
                result["error"] = f"{type(exc).__name__}: {str(exc)[:200]}"
        result.update(judge(row, result["raw"], ctx))
        results.append(result)
        print(f"{row['file']:<14} {'REVIEW' if result['needs_review'] else 'SILENT-ERROR' if result['silent_error'] else 'OK':<12} "
              f"wrong: {', '.join(f for f, ok in result['matches'].items() if not ok) or '-'}{'  [' + result['error'] + ']' if result['error'] else ''}", flush=True)
        if pause:
            time.sleep(pause)
    return {"date": date.today().isoformat(), "model": model, "source": source, "summary": summarize(results), "bills": results}


def rescore(folder: Path, saved: Path) -> dict:
    """Re-judge the readings saved in an earlier report against the CURRENT app checks, without calling the model again.
    Valid because everything after `extract_bill` is deterministic code; use it to measure a change to `bill_to_draft`."""
    from taxsetu_engine.tally_models import BookContext

    old = json.loads(saved.read_text(encoding="utf-8"))
    truth = {r["file"]: r for r in load_truth(folder)}
    ctx = BookContext(company="Bill test", state_code="29")
    bills = [{**{k: b[k] for k in ("file", "kind", "raw", "error")}, **judge(truth[b["file"]], b["raw"], ctx)} for b in old["bills"]]
    return {"date": date.today().isoformat(), "model": old["model"], "source": f"{old['source']}; readings from {old['date']} re-scored",
            "summary": summarize(bills), "bills": bills}


class _ReplayMessages:
    """Offline stand-in for the model: answers each bill with a prepared reading, in the SDK's response shape."""

    def __init__(self, readings):
        self.readings = iter(readings)

    def create(self, **_):
        reading = next(self.readings)
        if isinstance(reading, Exception):
            raise reading
        return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text=json.dumps(reading))])


def self_test(tmp: Path) -> None:
    """Five bills with known readings: right, caught by the GSTIN checksum, a silent error, a CGST half-rate the code corrects,
    and a failed request. Checks the arithmetic of the report."""
    from taxsetu_agents.claude_llm import BILL_KEYS, ClaudeLlm

    right = {"file": "B001.png", "kind": "printed", "supplier_name": "Sample Traders", "supplier_gstin": "29ABCDE1234F1Z5",
             "invoice_no": "ST-101", "invoice_date": "2026-11-03", "taxable": "1000.00", "rate": "18", "total_amount": "1180.00"}
    from taxsetu_engine.gst import gstin_check_char
    right["supplier_gstin"] = right["supplier_gstin"][:14] + gstin_check_char(right["supplier_gstin"][:14])
    truth = [right, {**right, "file": "B002.png", "kind": "thermal"}, {**right, "file": "B003.png", "kind": "handwritten"},
             {**right, "file": "B004.png", "kind": "printed"}, {**right, "file": "B005.png", "kind": "hard"}]
    with open(tmp / "truth.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["file", "kind", *FIELDS])
        w.writeheader()
        w.writerows(truth)
    for t in truth:
        (tmp / t["file"]).write_bytes(b"\x89PNG fake")
    reading = {k: right.get(k, "") for k in BILL_KEYS}
    readings = [{**reading, "taxable": "1,000", "supplier_name": "M/s. SAMPLE TRADERS"},     # same values, printed differently: correct
                {**reading, "supplier_gstin": right["supplier_gstin"][:-1] + ("A" if right["supplier_gstin"][-1] != "A" else "B")},   # checksum catches it
                {**reading, "invoice_no": "ST-107"},                                           # wrong number, nothing can catch it
                {**reading, "rate": "9"},                                                      # copied "CGST @ 9%": the total proves 18
                RuntimeError("429 Too Many Requests")]                                         # says nothing about reading
    llm = ClaudeLlm(client=SimpleNamespace(messages=_ReplayMessages(readings)), model="replay")
    s = run(tmp, llm, "replay", "self-test")["summary"]
    assert s["bills"] == 4 and s["request_errors"] == 1, s
    assert s["field_accuracy_pct"]["supplier_name"] == 100.0 and s["field_accuracy_pct"]["taxable"] == 100.0, s
    assert s["field_accuracy_pct"]["supplier_gstin"] == 75.0 and s["field_accuracy_pct"]["invoice_no"] == 75.0, s
    assert s["field_accuracy_pct"]["rate"] == 75.0 and s["rate_fixed_by_code"] == 1, s    # the model was wrong, the app was right
    assert s["needs_review_pct"] == 25.0, s          # B002: GSTIN_INVALID
    assert s["silent_error_bills"] == ["B003.png"], s
    assert s["by_kind"]["handwritten"]["silent_errors"] == 1 and "hard" not in s["by_kind"], s


def load_env():
    path = HERE.parent / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and not line.lstrip().startswith("#"):
                os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dir", type=Path, help="folder with the bill photos and truth.csv")
    p.add_argument("--provider", choices=tuple(DEFAULT_MODELS), default="groq")
    p.add_argument("--model", help="override the model (defaults: " + ", ".join(f"{k}={v}" for k, v in DEFAULT_MODELS.items()) + ")")
    p.add_argument("--limit", type=int, help="only the first N bills")
    p.add_argument("--pause", type=float, default=0.0, help="seconds between requests (free tiers rate-limit)")
    p.add_argument("--source", default="real bills", help='what the bills are, for the report, e.g. "synthetic rendered photos"')
    p.add_argument("--self-test", action="store_true", help="offline check of the scoring, no model needed")
    p.add_argument("--rescore", type=Path, metavar="REPORT_JSON", help="re-judge the readings saved in an earlier report with the current app checks (no model calls)")
    a = p.parse_args(argv)
    if a.self_test:
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            self_test(Path(tmp))
        print("self-test passed")
        return 0
    if not a.dir or not (a.dir / "truth.csv").is_file():
        p.error("--dir must be a folder containing truth.csv (see docs/BILL_TEST_KIT.md)")
    if a.rescore:
        report = rescore(a.dir, a.rescore)
    else:
        load_env()
        model = a.model or DEFAULT_MODELS[a.provider]
        report = run(a.dir, make_llm(a.provider, model), model, a.source, a.limit, a.pause)
    (a.dir / "report.json").write_text(json.dumps(report, indent=2, default=str) + "\n", encoding="utf-8")
    (a.dir / "report.md").write_text(markdown(report), encoding="utf-8")
    print("\n" + markdown(report))
    print(f"Reports written to {a.dir / 'report.json'} and {a.dir / 'report.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
