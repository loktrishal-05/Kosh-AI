import test from "node:test";
import assert from "node:assert/strict";
import { LANGS } from "./ownerText.ts";
import { OWNER_APPROVAL, extractBillSummary, ownerBillFacts, ownerBillSpeech, ownerFlagText } from "./ownerApproval.ts";
import type { Bill } from "./tallyApi.ts";

const sampleBill: Bill = {
  extracted: {
    supplier_name: "Sri Lakshmi Traders",
    supplier_gstin: "29ABCDE1234F1Z5",
    invoice_no: "INV-2026-042",
    invoice_date: "2026-11-18",
    taxable: "10000.00",
    rate: "18",
    total_amount: "11800.00",
  },
  draft: {
    vtype: "Purchase",
    date: "2026-11-18",
    party: "Sri Lakshmi Traders",
    party_gstin: "29ABCDE1234F1Z5",
    number: "INV-2026-042",
    narration: "Purchase INV-2026-042",
    flags: ["RATE_FROM_CGST_SGST"],
    lines: [
      { ledger: "Purchases", amount: "10000.00", side: "Dr" },
      { ledger: "Input CGST", amount: "900.00", side: "Dr" },
      { ledger: "Input SGST", amount: "900.00", side: "Dr" },
      { ledger: "Sri Lakshmi Traders", amount: "11800.00", side: "Cr" },
    ],
  },
  questions: [],
  flags: ["RATE_FROM_CGST_SGST"],
  plain: "Bought goods from Sri Lakshmi Traders for Rs 11,800.00.",
};

test("English, Hindi and Kannada owner approval copy share identical non-empty keys, placeholders, and scripts", () => {
  const keys = Object.keys(OWNER_APPROVAL.en) as (keyof typeof OWNER_APPROVAL.en)[];
  const placeholders = (s: string) => (s.match(/\{[\w]+\}/g) ?? []).sort().join(",");
  for (const lang of ["hi", "kn"] as const) {
    assert.deepEqual(Object.keys(OWNER_APPROVAL[lang]), keys);
    for (const key of keys) {
      const value = OWNER_APPROVAL[lang][key];
      assert.ok(value.trim().length > 0, `${lang}.${key} is empty`);
      assert.equal(placeholders(value), placeholders(OWNER_APPROVAL.en[key]), `${lang}.${key} placeholders`);
      if (lang === "hi") assert.match(value, /[\u0900-\u097F]/, `hi.${key} missing Devanagari`);
      if (lang === "kn") assert.match(value, /[\u0C80-\u0CFF]/, `kn.${key} missing Kannada`);
    }
  }
});

test("extractBillSummary computes exact Indian rupee GST and total without float drift", () => {
  const summary = extractBillSummary(sampleBill, "en");
  assert.equal(summary.supplier, "Sri Lakshmi Traders");
  assert.equal(summary.invoiceNo, "INV-2026-042");
  assert.equal(summary.taxable, "₹10,000.00");
  assert.equal(summary.gst, "₹1,800.00 (18% GST)");
  assert.equal(summary.total, "₹11,800.00");
  assert.equal(summary.hasBlockingRisk, false);
  assert.equal(summary.warnings.length, 1);
  assert.match(summary.warnings[0], /CGST and SGST/);
});

test("extractBillSummary marks incomplete bills and TOTAL_MISMATCH as blocking risk", () => {
  const incomplete: Bill = {
    extracted: { supplier_name: "Cash Shop", taxable: "5000", rate: "18", total_amount: "6500" },
    draft: null,
    questions: ["The total printed on the bill (6500) does not match taxable value plus GST (5900.00)."],
    flags: ["TOTAL_MISMATCH", "NEW_LEDGER:Cash Shop"],
  };
  const hi = extractBillSummary(incomplete, "hi");
  assert.equal(hi.hasBlockingRisk, true);
  assert.equal(hi.invoiceNo, OWNER_APPROVAL.hi.notRead);
  assert.equal(hi.gst, "18% GST दर");
  assert.ok(hi.warnings.some(w => /प्रिंट किया गया कुल/.test(w)));
  assert.ok(hi.warnings.some(w => /Cash Shop/.test(w)));
});

test("ownerFlagText translates known flags in EN, HI and KN and preserves unknown flags", () => {
  for (const { code } of LANGS) {
    assert.ok(ownerFlagText("TOTAL_MISMATCH", code).length > 10);
    assert.ok(ownerFlagText("NEW_LEDGER:Rao Metals", code).includes("Rao Metals"));
    assert.equal(ownerFlagText("CUSTOM_FLAG", code), "CUSTOM_FLAG");
  }
});

test("ownerBillSpeech and ownerBillFacts include key figures in all three languages", () => {
  for (const { code } of LANGS) {
    const spoken = ownerBillSpeech(sampleBill, code);
    assert.ok(spoken.includes("Sri Lakshmi Traders"));
    assert.ok(spoken.includes("INV-2026-042"));
    assert.ok(spoken.includes("₹11,800.00"));
    const facts = ownerBillFacts(sampleBill, code);
    assert.ok(facts && facts.items.length === 7);
  }
  assert.equal(ownerBillFacts(null, "en"), null);
});
