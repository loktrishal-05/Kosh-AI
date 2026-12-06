"use client";

import { useEffect, useRef, useState } from "react";
import type { mapReconResponse } from "../../lib/importer/results";
import type { Lang } from "../../lib/ownerText";
import { currentSession } from "../../lib/session";
import { SUPPLIER_REMINDER } from "../../lib/supplierReminderText";
import { VENDOR_TEXT } from "../../lib/vendorText";
import styles from "../import/import.module.css";

const path = "/api/v1/whatsapp/supplier-reminders";
const outcomes = {
  ACCEPTED: "accepted", REJECTED: "rejected", UNKNOWN: "uncertain",
  PENDING: "uncertain", ALREADY_PROCESSED: "processed",
} as const;
type Contact = { supplier_gstin: string; phone_last4: string; token: string };
type Status = typeof outcomes[keyof typeof outcomes] | "cooldown" | "capped" | "unavailable" | "invalid";
type ChaseRows = ReturnType<typeof mapReconResponse>["chase"];

export function SupplierReminder({ chase, period, lang }: { chase: ChaseRows; period: string; lang: Lang }) {
  const t = SUPPLIER_REMINDER[lang];
  const [contact, setContact] = useState<Contact>();
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState<Status>();
  const [sending, setSending] = useState(false);
  const attemptIds = useRef(new Map<string, string>());
  const token = currentSession()?.token;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    async function loadContact() {
      try {
        const response = await fetch(path, {
          cache: "no-store", headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && /^[0-9A-Z]{15}$/.test(data?.supplier_gstin) && /^\d{4}$/.test(data?.phone_last4)) {
          setContact({ supplier_gstin: data.supplier_gstin, phone_last4: data.phone_last4, token: token! });
        }
      } catch { /* Draft-and-copy remains available if this optional capability is offline. */ }
    }
    void loadContact();
    return () => controller.abort();
  }, [token]);

  if (!contact || contact.token !== token) return null;
  const eligible = chase.filter(row => row.source.gstin.toUpperCase() === contact.supplier_gstin);
  if (!eligible.length) return null;
  const invoice = eligible.find(row => row.source.row === selected);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!invoice || sending || !contact || currentSession()?.token !== contact.token) return;
    const key = `${contact.supplier_gstin}|${period}|${invoice.source.invNo}`;
    setSending(true);
    setStatus(undefined);
    try {
      const requestId = attemptIds.current.get(key) ?? crypto.randomUUID();
      attemptIds.current.set(key, requestId);
      const response = await fetch(path, {
        method: "POST",
        headers: { Authorization: `Bearer ${contact.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: requestId, supplier_gstin: contact.supplier_gstin, invoice_no: invoice.source.invNo, period, status: invoice.status,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) {
        setStatus(({ 409: "capped", 422: "invalid", 429: "cooldown" } as const)[response.status as 409 | 422 | 429] ?? "unavailable");
        return;
      }
      const data = await response.json();
      setStatus(Object.hasOwn(outcomes, data?.status) ? outcomes[data.status as keyof typeof outcomes] : "uncertain");
    } catch {
      setStatus("uncertain");
    } finally {
      setSending(false);
    }
  }

  return <section className={`${styles.chase} no-print`} aria-labelledby="recon-wa-test">
    <h3 id="recon-wa-test">{t.title}</h3>
    <p>{t.contact.replace("{last4}", contact.phone_last4)}</p>
    <form onSubmit={send}>
      <div className={styles.fields}>
        <label>{t.invoice}
          <select value={selected} onChange={event => { setSelected(event.target.value); setStatus(undefined); }} disabled={sending}>
            <option value="">{t.choose}</option>
            {eligible.map(row => <option key={row.source.row} value={row.source.row}>
              {row.source.invNo} · {VENDOR_TEXT[lang][row.status]}
            </option>)}
          </select>
        </label>
      </div>
      <div className={styles.actions}>
        <button type="submit" disabled={!invoice || sending || status === "accepted"}>{sending ? t.sending : t.send}</button>
      </div>
      {status && <p role="status">{t[status]}</p>}
    </form>
  </section>;
}
