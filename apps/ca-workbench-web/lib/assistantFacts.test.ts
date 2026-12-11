import test from "node:test";
import assert from "node:assert/strict";
import { booksFacts, clientFacts, matrixFacts, ownerFacts, type AssistantFacts } from "./assistantFacts.ts";
import { clients } from "./mock.ts";
import { decimalPaise } from "./money.ts";

function values(facts: AssistantFacts | null) {
  assert.ok(facts);
  assert.ok(facts.topic.length <= 60 && facts.items.length >= 1 && facts.items.length <= 60);
  assert.equal(new Set(facts.items.map(item => item.key)).size, facts.items.length);
  assert.ok(facts.items.every(item => item.key.length <= 40 && item.label.length <= 80));
  return Object.fromEntries(facts.items.map(item => [item.key, item.value]));
}

test("owner facts use the same countdown and mismatch definitions as the cards", () => {
  const client = { ...clients[1], deadline: "2026-11-20", netGstPayablePaise: 12341 };
  assert.equal(ownerFacts(undefined, new Date()), null);
  const facts = ownerFacts(client, new Date(2026, 10, 18, 12));
  assert.deepEqual(values(facts), {
    tax_payable: "123.41", due_date: "2026-11-20", days_left: 2, missing_bills: client.pendingVendor2b,
    mismatched_bills: client.invoices.filter(invoice => ["FUZZY", "MISMATCH"].includes(invoice.status)).length,
    cash_coverage: client.cashRatioPct, client_name: client.businessName, gstin: client.gstin,
  });
  const late = values(ownerFacts(client, new Date(2026, 10, 22)));
  assert.equal(late.days_overdue, 2);
  assert.equal(late.days_left, undefined);
});

test("client facts identify the generated demo and include verified ITC only when present", () => {
  const client = clients[0];
  assert.equal(clientFacts(null), null);
  const facts = clientFacts(client);
  assert.match(facts!.topic, /generated demo data/);
  assert.deepEqual(values(facts), {
    net_gst_payable: decimalPaise(client.netGstPayablePaise), exceptions: 0, ready_to_file: "Yes",
    client_name: client.businessName, gstin: client.gstin, exact: client.invoices.length, fuzzy: 0, mismatch: 0, missing_2b: 0,
  });
  const verified = clientFacts(client, { eligible_itc: "400.02", deferred_itc: 0 });
  assert.equal(values(verified).eligible_itc, "400.02");
  assert.equal(values(verified).deferred_itc, 0);
});

test("Matrix facts aggregate just the visible clients and identify a single matching client", () => {
  assert.equal(matrixFacts(null), null);
  assert.equal(matrixFacts([]), null);
  const visible = clients.slice(0, 2), facts = matrixFacts(visible);
  assert.match(facts!.topic, /generated demo data/);
  const data = values(facts);
  assert.equal(data.visible_clients, 2);
  assert.equal(data.exceptions, visible[1].exceptions);
  assert.equal(data.ready_clients, 1);
  assert.equal(data.net_gst_payable, decimalPaise(visible[0].netGstPayablePaise + visible[1].netGstPayablePaise));
  assert.equal(Number(data.exact) + Number(data.fuzzy) + Number(data.mismatch) + Number(data.missing_2b), visible.flatMap(client => client.invoices).length);
  assert.equal(data.gstin, undefined);
  const single = values(matrixFacts([visible[1]]));
  assert.equal(single.gstin, visible[1].gstin);
  assert.equal(single.client_name, visible[1].businessName);
  assert.equal(single.ready_to_file, "No");
});

const trial_balance = { balanced: false, rows: [] };
test("business books use signed decimal rupees and exact totals across trading and profit and loss", () => {
  assert.equal(booksFacts(null, "business"), null);
  const statements = {
    trading: { net_sales: "90071992547409.92", cost_of_goods_sold: "90071992547409.91", closing_stock: "0" },
    profit_loss: { total_other_income: "0.09", total_expenses: "0.11", net_profit: "-0.01" },
    balance_sheet: {
      assets: { Cash: "-5", Bank: "12.22" }, liabilities: { Loan: "2.88", Creditors: "1.13" },
      total_assets: "7.22", total_liabilities_and_capital: "7.22", capital: { closing: "3.21" },
    },
  };
  assert.deepEqual(values(booksFacts({ statements, trial_balance }, "business")), {
    trial_balance: "No", net_profit: "-0.01", total_income: "90071992547410.01", total_expenses: "90071992547410.02",
    closing_stock: "0.00", cash_bank: "7.22", total_assets: "7.22", total_liabilities: "4.01", capital: "3.21",
  });
});

test("books use the appropriate surplus or savings figures and omit unavailable stock", () => {
  const statements = {
    income_expenditure: { surplus: "-1.10", total_income: "8.9", total_expenditure: "10" },
    income_expense: { savings: "20", total_income: "21", total_expenses: "1" },
    balance_sheet: { assets: {}, liabilities: {}, total_assets: "0", capital_fund: { closing: "-1.10" }, capital: { closing: "20" } },
  };
  assert.deepEqual(values(booksFacts({ statements, trial_balance }, "nonprofit")), {
    trial_balance: "No", surplus: "-1.10", total_income: "8.90", total_expenses: "10.00", cash_bank: "0.00",
    total_assets: "0.00", total_liabilities: "0.00", capital: "-1.10",
  });
  assert.deepEqual(values(booksFacts({ statements, trial_balance }, "individual")), {
    trial_balance: "No", savings: "20.00", total_income: "21.00", total_expenses: "1.00", cash_bank: "0.00",
    total_assets: "0.00", total_liabilities: "0.00", capital: "20.00",
  });
});

test("integer paise conversion preserves cents and signs without number rounding", () => {
  assert.equal(decimalPaise(-1), "-0.01");
  assert.equal(decimalPaise(9007199254740993n), "90071992547409.93");
  assert.throws(() => decimalPaise(9007199254740992), RangeError);
});
