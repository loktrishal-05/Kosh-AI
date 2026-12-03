"use client";
import { useRef, useState } from "react";
import { readBillFileBase64 } from "../../lib/billFile";
import { tallyApi } from "../../lib/tallyApi";
import { flagMessage, paise, rupees } from "../../lib/tallyFlow";

import { useTally } from "./TallyContext";

export function BillReader() {
  const { auth, drafts: { setup, billText: text, bill }, busy, billFile: file, setBillInput, run, addDrafts } = useTally();
  const [reading, setReading] = useState(false);
  const result = useRef<HTMLDivElement>(null);

  async function read() {
    setReading(true);
    setBillInput({ text, file });
    await run(async () => {
      const image_base64 = file ? await readBillFileBase64(file) : "";
      const bill = await tallyApi.readBill({ text, image_base64, media_type: file?.type || "image/jpeg", state_code: setup.state_code }, auth);
      setBillInput({ text, file, bill });
      return "";
    }, result);
    setReading(false);
  }
  return <div className="tally-subpanel"><h3>Have a supplier bill?</h3><p>Send a photo or paste the words from the paper. Check every figure before adding it.</p>
    <label>Bill photo (JPG, PNG or WebP, up to 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { setBillInput({ text, file: e.target.files?.[0] }); }} /></label>
    {file && <p>Selected photo: {file.name}</p>}
    <label>Bill text<textarea rows={4} maxLength={20000} value={text} onChange={e => { setBillInput({ text: e.target.value, file }); }} disabled={busy} /></label>
    <button disabled={busy || (!file && !text.trim())} onClick={() => void read()}>Read this bill</button>
    <div ref={result} tabIndex={-1} aria-live="polite" role="status">{reading && <p>Reading your bill...</p>}{bill && <>
      {bill.ai && <span className="chip neutral">{bill.ai.enabled ? "AI assist is on" : bill.ai.note}</span>}
      <table className="bill-fields"><caption>What I read from your bill (check it against the paper)</caption><tbody>{[["Supplier", "supplier_name"], ["GSTIN - supplier’s GST identification number", "supplier_gstin"], ["Invoice no - bill number", "invoice_no"], ["Date", "invoice_date"], ["Taxable value - amount before GST", "taxable"], ["GST rate - tax percentage", "rate"], ["Total", "total_amount"]].map(([label, key]) => <tr key={key}><th scope="row">{label}</th><td>{["taxable", "total_amount"].includes(key) && /^\d+(?:\.\d{1,2})?$/.test((bill.extracted[key] || "").replace(/,/g, "")) ? rupees(paise(bill.extracted[key]!.replace(/,/g, ""))) : bill.extracted[key] || "Not read"}</td></tr>)}</tbody></table>
      <ul>{bill.questions.map((q, i) => <li key={i}>{q}</li>)}{bill.flags.map((f, i) => <li key={`flag-${i}`}>{flagMessage(f)}</li>)}</ul><p>{bill.plain}</p>
      {bill.draft && <><table><caption>Recorded lines - the categories and both matching sides</caption><thead><tr><th>Ledger (category)</th><th>Side</th><th>Amount</th></tr></thead><tbody>{bill.draft.lines.map((l, i) => <tr key={i}><td>{l.ledger}</td><td>{l.side === "Dr" ? "Debit - money goes into" : "Credit - money comes out of"}</td><td>{rupees(paise(l.amount))}</td></tr>)}</tbody></table><button disabled={busy} onClick={() => void run(async () => { addDrafts([bill.draft!]); setBillInput({ text, file }); return "Bill added to your batch in Review and send."; })}>Add to my batch</button></>}
    </>}</div></div>;
}
