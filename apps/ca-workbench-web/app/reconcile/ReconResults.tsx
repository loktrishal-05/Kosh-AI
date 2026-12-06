"use client";

import Link from "next/link";
import { SaveToAccount } from "../../components/app/SaveToAccount";
import { useEffect, useMemo, useRef, useState } from "react";
import { PrintButton, PrintFooter, PrintMetadata } from "../../components/app/PrintButton";
import { useAssistantFacts, useWorkbenchLanguage } from "../../lib/assistantContext";
import type { AssistantFacts } from "../../lib/assistantFacts";
import { IMPORT_TEXT } from "../../lib/importText";
import { downloadCsv } from "../../lib/importer/exportCsv";
import { useImportRun } from "../../lib/importer/sessionRun";
import type { InvoiceStatus } from "../../lib/mock";
import { decimalPaise, formatMoney } from "../../lib/money";
import { vendorReminder } from "../../lib/vendors";
import { VENDOR_TEXT } from "../../lib/vendorText";
import { InvoiceTable } from "../import/InvoiceTable";
import styles from "../import/import.module.css";
import { SupplierReminder } from "./SupplierReminder";

const pageSize = 25;
const chips = {
  EXACT: ["success", "✓"], FUZZY: ["neutral", "≈"], MISMATCH: ["warning", "!"], MISSING_2B: ["warning", "×"],
};
const statuses = Object.keys(chips) as InvoiceStatus[];
const decimal = (paise?: number) => paise === undefined ? undefined : decimalPaise(paise);

export function ReconResults() {
  const { result, ready, memoryOnly, plan, workspace } = useImportRun();
  const { lang } = useWorkbenchLanguage();
  const t = IMPORT_TEXT[lang], v = VENDOR_TEXT[lang];
  const heading = useRef<HTMLHeadingElement>(null);
  const draftField = useRef<HTMLTextAreaElement>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [extraLimit, setExtraLimit] = useState(pageSize);
  const [copyState, setCopyState] = useState<{ gstin: string; copied: boolean; draft: string }>();
  const facts = useMemo<AssistantFacts | null>(() => {
    if (!result) return null;
    const e = IMPORT_TEXT.en;
    const { counts, eligiblePaise, deferredPaise, extraCount } = result;
    const top = result.suppliers.find(supplier => supplier.atRiskPaise > 0);
    return { topic: e.reconcileTitle, items: [
      { key: "matched", label: e.matched, value: counts.EXACT + counts.FUZZY, unit: "count" },
      { key: "mismatch", label: e.differences, value: counts.MISMATCH, unit: "count" },
      { key: "missing_2b", label: e.missing, value: counts.MISSING_2B, unit: "count" },
      { key: "exact", label: VENDOR_TEXT.en.EXACT, value: counts.EXACT, unit: "count" },
      { key: "fuzzy", label: VENDOR_TEXT.en.FUZZY, value: counts.FUZZY, unit: "count" },
      { key: "eligible_itc", label: e.eligible, value: decimalPaise(eligiblePaise), unit: "INR" },
      { key: "deferred_itc", label: e.deferred, value: decimalPaise(deferredPaise), unit: "INR" },
      ...(extraCount === undefined ? [] : [{ key: "only_in_2b", label: e.only2b, value: extraCount, unit: "count" as const }]),
      ...(top ? [{ key: "top_supplier", label: e.topSupplier, value: top.name, unit: "text" as const },
        { key: "top_supplier_at_risk", label: VENDOR_TEXT.en.atRisk, value: decimalPaise(top.atRiskPaise), unit: "INR" as const }] : []),
    ] };
  }, [result]);
  useAssistantFacts(facts);
  useEffect(() => { if (ready) heading.current?.focus(); }, [ready]);
  useEffect(() => { if (copyState && !copyState.copied) { draftField.current?.focus(); draftField.current?.select(); } }, [copyState]);

  let content = <p role="status">{t.loading}</p>;
  if (ready && !result) content = <section className={`panel ${styles.body}`}>
    <p>{t.emptyResults}</p>
    <div className={styles.actions}><Link className="button-link primary" href="/import">{t.importTitle}</Link>
      <Link className="button-link" href="/import?sample=1">{t.sample}</Link></div>
  </section>;
  if (result) {
    const { rows, chase, counts, eligiblePaise, deferredPaise, extra, extraCount } = result;
    const query = search.trim().toLowerCase();
    const visible = rows.filter(row => (!status || row.status === status) &&
      [row.name, row.source.gstin, row.source.invNo, row.matched?.invoiceNumber].some(value => value?.toLowerCase().includes(query)));
    const groups = Map.groupBy(chase, row => row.source.gstin.trim().toUpperCase());
    const headers = [t.status, t.name, t.supplierGstin, t.invoice, t.date, t.taxable, t.yourTax, t.pos,
      `${t.gstr2b} · ${t.invoice}`, `${t.gstr2b} · ${t.taxable}`, t.portalTax, `${t.gstr2b} · ${t.pos}`, t.reason];
    const exportRows = (items: typeof rows) => items.map(({ name, source, status, matched, matchedPos, reason }) =>
      [v[status], name, source.gstin, source.invNo, source.date, decimal(source.taxablePaise), decimal(source.taxPaise),
        source.pos, matched?.invoiceNumber, decimal(matched?.taxablePaise), decimal(matched?.taxPaise), matchedPos, reason]);
    const exportExtras = () => (extra ?? []).map(item => [t.only2b, item.name, item.gstin, "", item.date, "", "", "",
      item.invNo, decimal(item.taxablePaise), decimal(item.taxPaise), item.pos, ""]);
    content = <>
      {memoryOnly && <p className={styles.notice} role="status">{t.memoryOnly}</p>}
      <section className="summary" aria-label={t.reconcileTitle}>
        {[[t.matched, counts.EXACT + counts.FUZZY], [t.differences, counts.MISMATCH], [t.missing, counts.MISSING_2B],
          [t.only2b, extraCount ?? "—"], [t.eligible, formatMoney(eligiblePaise)], [t.deferred, formatMoney(deferredPaise)]].map(([label, value], index) =>
          <div className={`tile tile-${index}`} key={label}><span>{label}</span><strong className={index >= 4 ? "amount" : undefined}>{value}</strong>
            {index === 0 && <small>{v.EXACT} {counts.EXACT} · {v.FUZZY} {counts.FUZZY}</small>}</div>)}
      </section>
      {!!plan?.quality.warnings.itcUnavailable && <p className={styles.notice}>{t.unavailableItc} <strong>{plan.quality.warnings.itcUnavailable}</strong> · {t.itcNote}</p>}
      <section className="panel" aria-labelledby="recon-invoices">
        <div className="panel-heading"><h2 id="recon-invoices">{t.results}</h2>
          <button type="button" onClick={() => downloadCsv("gstr-2b-results.csv", [headers, ...exportRows(rows), ...exportExtras()])}>{t.downloadResults}</button>
        </div>
        <div className="toolbar">
          <label className="search">{t.search}<input type="search" value={search} onChange={event => { setSearch(event.target.value); setLimit(pageSize); }} /></label>
          <label>{t.status}<select value={status} onChange={event => { setStatus(event.target.value); setLimit(pageSize); }}>
            <option value="">{t.all}</option>{statuses.map(value => <option key={value} value={value}>{v[value]}</option>)}
          </select></label>
        </div>
        {visible.length ? <InvoiceTable title={t.results} headings={[t.status, t.name, t.invoice, t.date, t.yourTax, t.portalTax, t.reason]}>
          {visible.slice(0, limit).map(row => {
            const [color, icon] = chips[row.status];
            return <tr key={row.source.row}>
              <td><span className={`chip ${color}`}><span aria-hidden="true">{icon} </span>{v[row.status]}</span></td>
              <th scope="row">{row.name}<small className="mono">{row.source.gstin}</small></th>
              <td>{row.source.invNo}{row.matched && row.matched.invoiceNumber !== row.source.invNo && <small>2B · {row.matched.invoiceNumber}</small>}</td>
              <td>{row.source.date ?? "—"}</td><td>{formatMoney(row.source.taxPaise)}</td>
              <td>{row.matched ? formatMoney(row.matched.taxPaise) : "—"}</td><td>{row.reason ?? "—"}</td>
            </tr>;
          })}
        </InvoiceTable> : <p className="empty" role="status">{t.none}</p>}
        {visible.length > limit && <div className="table-more"><button type="button" onClick={() => setLimit(limit + pageSize)}>{t.more} ({Math.min(pageSize, visible.length - limit)})</button></div>}
      </section>
      <section className={`panel ${styles.body}`} aria-labelledby="recon-chase">
        <h2 id="recon-chase">{t.chase}</h2>
        {chase.length ? <>
          <p className="muted">{v.draftOnly}</p>
          <div className={styles.actions}><button type="button" onClick={() => downloadCsv("gstr-2b-chase.csv", [headers, ...exportRows(chase)])}>{t.downloadChase}</button></div>
          {result.toVendors().filter(vendor => groups.has(vendor.gstin)).map(vendor => {
            const items = groups.get(vendor.gstin)!;
            const label = `${v.copy} · ${vendor.name}`;
            return <div className={styles.chase} key={vendor.gstin}>
              <details><summary><strong>{vendor.name}</strong> · {vendor.gstin} · {items.length} · {formatMoney(vendor.atRiskPaise)}</summary>
                <ul>{items.map(item => <li key={item.source.row}>{item.source.invNo} · {v[item.status]} · {t.taxable} {formatMoney(item.source.taxablePaise)}
                  {" · "}{t.yourTax} {formatMoney(item.source.taxPaise)}{item.reason && ` · ${item.reason}`}</li>)}</ul>
              </details>
              <button type="button" aria-label={label} onClick={async () => {
                const draft = vendorReminder(vendor, lang);
                try { await navigator.clipboard.writeText(draft); setCopyState({ gstin: vendor.gstin, copied: true, draft }); }
                catch { setCopyState({ gstin: vendor.gstin, copied: false, draft }); }
              }}>{v.copy}</button>
              {copyState?.gstin === vendor.gstin && <><p className="no-print" role="status">{copyState.copied ? v.copied : v.copyFailed}</p>
                {!copyState.copied && <textarea aria-label={v.draft} ref={draftField} className={styles.draft} readOnly rows={5} value={copyState.draft} />}
              </>}
            </div>;
          })}
          {plan && <SupplierReminder key={`${plan.buyerGstin}:${plan.body.return_period}`} chase={chase} period={plan.body.return_period} lang={lang} />}
        </> : <p>{t.noChase}</p>}
      </section>
      <section className={`panel ${styles.body}`} aria-labelledby="recon-extra">
        <h2 id="recon-extra">{t.only2b}</h2>
        {extra === undefined ? <p>{t.extraUnavailable}</p> : extra.length === 0 ? <p>{t.noExtra}</p> :
          <InvoiceTable title={t.only2b} headings={[t.name, t.invoice, t.date, t.taxable, t.portalTax, t.pos]}>
            {extra.slice(0, extraLimit).map((row, index) => <tr key={index}>
              <th scope="row">{row.name}<small className="mono">{row.gstin}</small></th><td>{row.invNo}</td><td>{row.date ?? "—"}</td>
              <td>{formatMoney(row.taxablePaise)}</td><td>{formatMoney(row.taxPaise)}</td><td>{row.pos || "—"}</td>
            </tr>)}
          </InvoiceTable>}
        {!!extra && extra.length > extraLimit && <div className="table-more"><button type="button" onClick={() => setExtraLimit(extraLimit + pageSize)}>{t.more} ({Math.min(pageSize, extra.length - extraLimit)})</button></div>}
      </section>
      <p className="footnote">{t.askPrivacy}</p>
    </>;
  }
  return <div className={styles.workspace} lang={lang}>
    <header className="page-heading"><div><h1 ref={heading} tabIndex={-1}>{t.reconcileTitle}</h1>
      <PrintMetadata />
      {result && <p className="muted">{plan?.buyerGstin} · {plan?.body.return_period}</p>}</div>
      <div className="export-heading-actions no-print">
        {result && <Link className="button-link" href="/import">{t.importTitle}</Link>}
        <PrintButton />
      </div>
    </header>
    <SaveToAccount {...{ lang, workspace }} />
    {content}
    <PrintFooter />
  </div>;
}
