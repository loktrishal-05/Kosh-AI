import importlib.util
from datetime import date
from decimal import Decimal
from pathlib import Path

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
    (tmp_path / "truth.csv").write_text("file,kind,supplier_name\nB404.jpg,printed,X\n", encoding="utf-8")
    try:
        harness.load_truth(tmp_path)
    except SystemExit as e:
        assert "B404.jpg" in str(e)
    else:
        raise AssertionError("a truth row without its photo must stop the run")
