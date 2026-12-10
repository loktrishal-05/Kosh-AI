"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAssistantFacts, useWorkbenchLanguage } from "../../lib/assistantContext";
import { readBillFileBase64 } from "../../lib/billFile";
import { extractBillSummary, OWNER_APPROVAL, ownerBillFacts, ownerBillSpeech, type OwnerDecision } from "../../lib/ownerApproval";
import { LANGS, LISTEN, type Lang } from "../../lib/ownerText";
import { WORKBENCH } from "../../lib/workbenchText";
import { currentSession } from "../../lib/session";
import { bestVoice, canSynthesize, noVoiceFor, speechLanguage, speechText, speechUtterance } from "../../lib/speech";
import { tallyApi, type Bill } from "../../lib/tallyApi";
import { readTallyDrafts } from "../../lib/tallyDrafts";
import { ViewState } from "../app/ViewState";
import "./owner-approval.css";

export function OwnerBillApproval() {
  const { lang, setLang } = useWorkbenchLanguage();
  return <ViewState lang={lang}><OwnerApprovalContent lang={lang} setLang={setLang} /></ViewState>;
}

function OwnerApprovalContent({ lang, setLang }: { lang: Lang; setLang: (lang: Lang) => void }) {
  const t = OWNER_APPROVAL[lang];
  const [token, setToken] = useState("");
  const [company, setCompany] = useState<string>(t.companyDefault);
  const [stateCode, setStateCode] = useState("29");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [billText, setBillText] = useState("");
  const [reading, setReading] = useState(false);
  const [deciding, setDeciding] = useState<"approve" | "ca" | null>(null);
  const [error, setError] = useState("");
  const [bill, setBill] = useState<Bill | null>(null);
  const [decision, setDecision] = useState<OwnerDecision | null>(null);
  const [canSpeak, setCanSpeak] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechFailed, setSpeechFailed] = useState(false);

  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const session = currentSession();
    const authToken = session?.token ?? "";
    setToken(authToken);
    const saved = readTallyDrafts(authToken);
    setStateCode(saved.setup.state_code || "29");
    const initialCompany = saved.setup.company.trim() || session?.user?.name?.trim() || "";
    if (initialCompany) setCompany(initialCompany);
    setCanSpeak(canSynthesize(window));
    return () => {
      utterance.current = null;
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!file) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useAssistantFacts(useMemo(() => ownerBillFacts(bill, lang), [bill, lang]));

  function stopSpeech() {
    utterance.current = null;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setSpeechFailed(false);
  }

  function toggleListen() {
    if (!bill) return;
    if (speaking) { stopSpeech(); return; }
    stopSpeech();
    try {
      const voices = window.speechSynthesis?.getVoices?.() ?? [];
      if (noVoiceFor(voices, lang)) { setSpeechFailed(true); return; }  // "Could not read this bill aloud on this device."
      const text = speechText(ownerBillSpeech(bill, lang));
      const u = speechUtterance(text, speechLanguage(lang));
      const voice = bestVoice(voices, lang);
      if (voice) u.voice = voice;
      utterance.current = u;
      u.onend = () => { if (utterance.current === u) setSpeaking(false); };
      u.onerror = () => { if (utterance.current === u) { setSpeaking(false); setSpeechFailed(true); } };
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeaking(false);
      setSpeechFailed(true);
    }
  }

  async function readBill() {
    if (!file && !billText.trim()) return;
    stopSpeech();
    setReading(true);
    setError("");
    setDecision(null);
    try {
      const image_base64 = file ? await readBillFileBase64(file) : "";
      const result = await tallyApi.readBill(
        { text: billText, image_base64, media_type: file?.type || "image/jpeg", state_code: stateCode },
        token,
      );
      setBill(result);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      setError(err instanceof Error ? err.message : t.invalidFile);
    } finally {
      setReading(false);
    }
  }

  async function approveBill() {
    if (!bill?.draft || !token) return;
    stopSpeech();
    setDeciding("approve");
    setError("");
    try {
      const businessName = company.trim() || t.companyDefault;
      const staged = await tallyApi.stage({ company: businessName, drafts: [bill.draft] }, token);
      await tallyApi.approve(staged.batch_id, staged.payload_sha256, token);
      setDecision({ kind: "approved", batchId: staged.batch_id, sha256: staged.payload_sha256 });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.speechError);
    } finally {
      setDeciding(null);
    }
  }

  async function askCa() {
    if (!bill) return;
    stopSpeech();
    setDeciding("ca");
    setError("");
    try {
      if (bill.draft && token) {
        const businessName = company.trim() || t.companyDefault;
        const staged = await tallyApi.stage({ company: businessName, drafts: [bill.draft] }, token);
        setDecision({ kind: "held", batchId: staged.batch_id, sha256: staged.payload_sha256 });
      } else {
        setDecision({ kind: "held" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.speechError);
    } finally {
      setDeciding(null);
    }
  }

  const summary = bill ? extractBillSummary(bill, lang) : null;
  const busy = reading || deciding !== null;
  const statusLabel = decision?.kind === "approved"
    ? `✓ ${t.statusApproved}`
    : decision?.kind === "held"
      ? `⏳ ${t.statusHeld}`
      : !bill?.draft
        ? `! ${t.statusIncomplete}`
        : summary?.warnings.length
          ? `! ${t.statusWarn}`
          : `✓ ${t.statusReady}`;

  return <section className="owner-approve" lang={lang}>
    <Link className="owner-approve-back" href="/owner">{t.backToStatus}</Link>
    <p className="eyebrow">{t.eyebrow}</p>
    <h1>{t.title}</h1>
    <p className="owner-approve-sub">{t.subtitle}</p>

    <div className="owner-approve-langs" role="group" aria-label={WORKBENCH[lang].language}>
      {LANGS.map(choice => (
        <button key={choice.code} type="button" lang={choice.code} aria-pressed={lang === choice.code}
          onClick={() => { stopSpeech(); setLang(choice.code); }}>
          {choice.label}
        </button>
      ))}
    </div>

    <div className="owner-approve-box">
      <label className="owner-approve-field">
        <span>{t.companyLabel}</span>
        <input value={company} maxLength={120} disabled={busy} onChange={e => setCompany(e.target.value)} />
      </label>

      <label className="owner-photo-picker" htmlFor="owner-bill-photo">
        <span>{t.takePhoto}</span>
        <input id="owner-bill-photo" type="file" accept="image/*" capture="environment" disabled={busy}
          onChange={e => { setFile(e.target.files?.[0] ?? null); setError(""); }} />
      </label>
      <p className="owner-photo-meta">{file ? `${t.selectedPhoto} ${file.name}` : t.photoHint}</p>
      {previewUrl && <img className="owner-photo-preview" src={previewUrl} alt={file?.name || t.selectedPhoto} />}

      <details className="owner-approve-details">
        <summary>{t.pasteToggle}</summary>
        <label className="owner-approve-field">
          <span>{t.billTextLabel}</span>
          <textarea rows={3} maxLength={20000} value={billText} disabled={busy} onChange={e => setBillText(e.target.value)} />
        </label>
      </details>

      <button type="button" className="primary owner-btn-full" disabled={busy || (!file && !billText.trim())} onClick={() => void readBill()}>
        {reading ? t.reading : t.readBill}
      </button>
    </div>

    {error && <div className="panel empty" role="alert"><p>{error}</p></div>}

    {bill && summary && (
      <div ref={resultRef} tabIndex={-1} className={`owner-bill-card ${decision ? "done" : summary.hasBlockingRisk || summary.warnings.length ? "warn" : ""}`} aria-live="polite">
        <p className="owner-bill-status" role="status">{statusLabel}</p>
        <dl className="owner-bill-dl">
          <div className="owner-bill-row"><dt>{t.supplier}</dt><dd>{summary.supplier}</dd></div>
          <div className="owner-bill-row"><dt>{t.gstin}</dt><dd>{summary.gstin}</dd></div>
          <div className="owner-bill-row"><dt>{t.invoiceNo}</dt><dd>{summary.invoiceNo}</dd></div>
          <div className="owner-bill-row"><dt>{t.date}</dt><dd>{summary.date}</dd></div>
          <div className="owner-bill-row"><dt>{t.taxable}</dt><dd>{summary.taxable}</dd></div>
          <div className="owner-bill-row"><dt>{t.gst}</dt><dd>{summary.gst}</dd></div>
          <div className="owner-bill-row total"><dt>{t.total}</dt><dd>{summary.total}</dd></div>
        </dl>

        {canSpeak ? (
          <button type="button" className="owner-listen owner-btn-full" aria-pressed={speaking} onClick={toggleListen}>
            {LISTEN[lang][speaking ? 1 : 0]}
          </button>
        ) : <p className="footnote">{t.speechUnavailable}</p>}
        {speechFailed && <div className="panel empty" role="alert"><p>{t.speechError}</p><button type="button" onClick={toggleListen}>{t.retry}</button></div>}

        {summary.warnings.length > 0 && (
          <div className="owner-bill-warnings">
            <h2>{t.warningsTitle}</h2>
            <ul>{summary.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </div>
        )}

        {!bill.draft && <p className="footnote">{t.cannotApproveNote}</p>}

        <div className="owner-bill-actions">
          <button type="button" className="owner-approve-btn primary" disabled={busy || !bill.draft || !!decision} onClick={() => void approveBill()}>
            {deciding === "approve" ? t.approvingBtn : t.approveBtn}
          </button>
          <button type="button" className="owner-ca-btn" disabled={busy || !!decision} onClick={() => void askCa()}>
            {deciding === "ca" ? t.askingCaBtn : t.askCaBtn}
          </button>
        </div>

        {decision?.kind === "approved" && (
          <p className="owner-decision-note" role="status">
            {t.approvedNote.replace("{hash}", decision.sha256.slice(0, 12)).replace("{batch}", decision.batchId.slice(0, 8))}
          </p>
        )}
        {decision?.kind === "held" && (
          <p className="owner-decision-note held" role="status">
            {decision.batchId && decision.sha256
              ? t.heldNote.replace("{batch}", decision.batchId.slice(0, 8)).replace("{hash}", decision.sha256.slice(0, 12))
              : t.heldLocalNote}
          </p>
        )}
      </div>
    )}

    <p className="footnote">{t.safeFootnote}</p>
  </section>;
}
