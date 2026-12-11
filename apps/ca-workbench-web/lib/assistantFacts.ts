import { ASSISTANT } from "./assistantText.ts";
import type { Conversion, EntityType, StatementValue } from "./booksApi.ts";
import { isAmount } from "./booksFlow.ts";
import type { Client, InvoiceStatus } from "./mock.ts";
import { decimalPaise } from "./money.ts";
import { ownerFigures } from "./ownerText.ts";
import { paise } from "./tallyFlow.ts";

export type AssistantFact = { key: string; label: string; value: string | number; unit: "INR" | "count" | "percent" | "date" | "text" };
export type AssistantFacts = { topic: string; items: AssistantFact[] };

const { labels, topics } = ASSISTANT.en;
type FactKey = keyof typeof labels;
const fact = (key: FactKey, value: string | number, unit: AssistantFact["unit"]): AssistantFact => ({ key, label: labels[key], value, unit });
const count = (key: FactKey, value: number) => fact(key, value, "count");
const money = (key: FactKey, value: number | bigint) => fact(key, decimalPaise(value), "INR");
const yesNo = (key: FactKey, value: boolean) => fact(key, value ? "Yes" : "No", "text");

function invoiceCounts(clients: readonly Client[]) {
  const totals = { EXACT: 0, FUZZY: 0, MISMATCH: 0, MISSING_2B: 0 };
  for (const client of clients) for (const invoice of client.invoices) totals[invoice.status]++;
  return (Object.keys(totals) as InvoiceStatus[]).map(status => count(status.toLowerCase() as Lowercase<InvoiceStatus>, totals[status]));
}
function identity(client: Client) {
  return [fact("client_name", client.businessName, "text"), fact("gstin", client.gstin, "text")];
}

export function ownerFacts(client: Client | null | undefined, today: Date): AssistantFacts | null {
  if (!client) return null;
  const { days, late, mismatched } = ownerFigures(client, today);
  return { topic: topics.owner, items: [
    money("tax_payable", client.netGstPayablePaise),
    fact("due_date", client.deadline, "date"),
    late ? count("days_overdue", late) : count("days_left", days),  // never report "0 days left" for a missed date
    count("missing_bills", client.pendingVendor2b),
    count("mismatched_bills", mismatched),
    fact("cash_coverage", client.cashRatioPct, "percent"),
    ...identity(client),
  ] };
}

export function clientFacts(client: Client | null | undefined, itc?: { eligible_itc: string | number; deferred_itc: string | number }): AssistantFacts | null {
  if (!client) return null;
  return { topic: topics.client, items: [
    money("net_gst_payable", client.netGstPayablePaise),
    count("exceptions", client.exceptions),
    yesNo("ready_to_file", client.readyToFile),
    ...identity(client), ...invoiceCounts([client]),
    ...(itc ? [fact("eligible_itc", itc.eligible_itc, "INR"), fact("deferred_itc", itc.deferred_itc, "INR")] : []),
  ] };
}

export function matrixFacts(clients: readonly Client[] | null): AssistantFacts | null {
  if (!clients?.length) return null;
  return { topic: topics.matrix, items: [
    count("visible_clients", clients.length),
    count("exceptions", clients.reduce((sum, client) => sum + client.exceptions, 0)),
    clients.length === 1 ? yesNo("ready_to_file", clients[0].readyToFile)
      : count("ready_clients", clients.filter(client => client.readyToFile).length),
    money("net_gst_payable", clients.reduce((sum, client) => sum + BigInt(client.netGstPayablePaise), 0n)),
    ...(clients.length === 1 ? identity(clients[0]) : []), ...invoiceCounts(clients),
  ] };
}

function asPaise(value: StatementValue | undefined): bigint | undefined {
  if (!isAmount(value)) return undefined;
  return value.startsWith("-") ? -paise(value.slice(1)) : paise(value);
}

export function booksFacts(result: Pick<Conversion, "statements" | "trial_balance"> | null, entity: EntityType): AssistantFacts | null {
  if (!result) return null;
  const { balance_sheet: sheet, trading, profit_loss: profit, income_expenditure: nonprofit, income_expense: individual } = result.statements;
  const assets = typeof sheet?.assets === "object" ? sheet.assets : undefined;
  const liabilities = typeof sheet?.liabilities === "object" ? sheet.liabilities : undefined;
  const capital = entity === "nonprofit" ? sheet?.capital_fund : sheet?.capital;
  const items = [yesNo("trial_balance", result.trial_balance.balanced)];
  function add(key: FactKey, value: bigint | undefined) {
    if (value !== undefined) items.push(money(key, value));
  }
  const sales = asPaise(trading?.net_sales), otherIncome = asPaise(profit?.total_other_income);
  const expenses = asPaise(profit?.total_expenses), cost = asPaise(trading?.cost_of_goods_sold);
  if (entity === "business") {
    add("net_profit", asPaise(profit?.net_profit));
    add("total_income", sales !== undefined && otherIncome !== undefined ? sales + otherIncome : undefined);
    add("total_expenses", cost !== undefined && expenses !== undefined ? cost + expenses : undefined);
    add("closing_stock", asPaise(trading?.closing_stock));
  } else {
    add(entity === "nonprofit" ? "surplus" : "savings", asPaise(entity === "nonprofit" ? nonprofit?.surplus : individual?.savings));
    add("total_income", asPaise(entity === "nonprofit" ? nonprofit?.total_income : individual?.total_income));
    add("total_expenses", asPaise(entity === "nonprofit" ? nonprofit?.total_expenditure : individual?.total_expenses));
  }
  if (assets) add("cash_bank", (asPaise(assets.Cash) ?? 0n) + (asPaise(assets.Bank) ?? 0n));
  add("total_assets", asPaise(sheet?.total_assets));
  add("total_liabilities", asPaise(sheet?.total_liabilities) ??
    (liabilities && Object.values(liabilities).reduce<bigint>((sum, value) => sum + (asPaise(value) ?? 0n), 0n)));
  add("capital", asPaise(typeof capital === "object" ? capital.closing : undefined));
  return { topic: topics.books, items };
}
