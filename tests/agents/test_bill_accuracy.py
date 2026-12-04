import importlib.util
from datetime import date
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
from taxsetu_engine.gst import gstin_check_char
from taxsetu_engine.tally_models import BookContext

path = Path(__file__).resolve().parents[2] / "scripts" / "bill_accuracy.py"
spec = importlib.util.spec_from_file_location("bill_accuracy", path)
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)


def test_self_test_scores_right_caught_and_silent_bills(tmp_path):
    harness.self_test(tmp_path)


def test_norm_treats_printing_styles_as_equal_but_not_other_dates():
    assert harness.norm("taxable", "Rs 1,25,000") == harness.norm("taxable", "125000.00") == Decimal("125000.00")
    assert harness.norm("rate", "18%") == harness.norm("rate", "18.0")
    assert harness.norm("supplier_name", "M/s. Sri Ganesh Traders.") == harness.norm("supplier_name", "SRI GANESH TRADERS")
    assert harness.norm("supplier_gstin", "29abcde 1234f1z5") == "29ABCDE1234F1Z5"
    assert harness.norm("invoice_date", "2026-11-03") == date(2026, 11, 3)
    assert harness.norm("invoice_date", "03/11/2026") != date(2026, 11, 3)      # the app cannot use a non-ISO date, so it counts as wrong
    assert harness.norm("invoice_no", "") is None


def test_missing_truth_file_is_refused(tmp_path):
    write_truth(tmp_path, "B404.jpg,printed,X,,,,,,")
    with pytest.raises(SystemExit, match="B404.jpg must exist"):
        harness.load_truth(tmp_path)


def write_truth(folder, *rows):
    (folder / "truth.csv").write_text("file,kind," + ",".join(harness.FIELDS) + "\n" + "\n".join(rows), encoding="utf-8")


@pytest.mark.parametrize(("rows", "message"), [
    ((), "at least one"),
    (("../B001.png,printed,X,,,,,,",), "within the dataset"),
    (("B001.png,printed,X",), "expected 9 columns"),
    (("B001.png,printed,X,,,,,,", "b001.png,printed,X,,,,,,"), "duplicate photo"),
])
def test_invalid_manifest_is_refused(tmp_path, rows, message):
    (tmp_path / "B001.png").write_bytes(b"test")
    write_truth(tmp_path, *rows)
    with pytest.raises(SystemExit, match=message):
        harness.load_truth(tmp_path)


def test_check_and_failed_run_report_no_accuracy(tmp_path, monkeypatch):
    (tmp_path / "B001.png").write_bytes(b"test")
    write_truth(tmp_path, "B001.png,printed,X,,,,,,")
    monkeypatch.setattr(harness, "load_env", lambda: pytest.fail("offline check loaded provider configuration"))
    assert harness.main(["--dir", str(tmp_path), "--check"]) == 0
    assert not (tmp_path / "report.json").exists()

    def failed_read(*args):
        raise RuntimeError("private provider response")

    monkeypatch.setattr(harness, "load_env", lambda: None)
    monkeypatch.setattr(harness, "make_llm", lambda *_: SimpleNamespace(extract_bill=failed_read))
    assert harness.main(["--dir", str(tmp_path), "--source", "synthetic"]) == 1
    markdown = (tmp_path / "report.md").read_text(encoding="utf-8")
    assert "0 of 1 bills scored" in markdown and "**N/A**" in markdown
    assert "private provider response" not in (tmp_path / "report.json").read_text(encoding="utf-8")


def test_silent_error_uses_the_invoice_reference_the_app_drafts():
    gstin = "29ABCDE1234F1Z"
    bill = dict(supplier_name="Sample Traders", supplier_gstin=gstin + gstin_check_char(gstin),
                invoice_no="ST-123456789012345", invoice_date="2026-11-03", taxable="1000.00", rate="18", total_amount="1180.00")
    result = harness.judge(bill, bill, BookContext(state_code="29"))
    assert result["matches"]["invoice_no"] and result["silent_error"]
    assert result["wrong_fields"] == ["invoice_no"]
