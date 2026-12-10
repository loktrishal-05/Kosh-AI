"use client";
import { useEffect, useRef, useState } from "react";
import { tallyApi, type Batch } from "../../lib/tallyApi";
import { useTally } from "./TallyContext";
import { TallySkeleton } from "./TallySkeleton";
import { flagMessage, paise, rupees } from "../../lib/tallyFlow";

function batchStatus(batch: Batch): string {
  switch (batch.status) {
    case "PENDING_APPROVAL": return "Waiting for your approval";
    case "APPROVED": return "Approved - your Tally bridge will post it within about a minute";
    case "POSTED": return batch.ack?.created ? `Posted to Tally (created ${batch.ack.created})` : "Posted to Tally";   // some Tally replies carry no counts
    case "FAILED": return `Tally refused it: ${batch.ack?.errors?.join("; ") || "No error details returned. Check your bridge."}`;
    case "REJECTED": return "Rejected - this batch will not be sent to Tally";
  }
}
export function ApprovalPanel({ token }: { token: string }) {
  const { drafts: { selected: batch }, selectBatch, updateBatch, batches } = useTally();
  const { data: history, loading, error, refresh } = batches;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pollMessage, setPollMessage] = useState("");
  const result = useRef<HTMLDivElement>(null);
  const action = useRef(0);
  const actionPending = useRef(false);
  const currentBatch = useRef(batch);
  useEffect(() => { currentBatch.current = batch; }, [batch]);
  const batchId = batch?.batch_id;
  const final = !!batch && ["POSTED", "FAILED", "REJECTED"].includes(batch.status);

  async function run(work: () => Promise<void>) {
    action.current++;
    actionPending.current = true;
    setBusy(true); setMessage("");
    try { await work(); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update the batch. Try again."); }
    finally {
      actionPending.current = false;
      setBusy(false);
      requestAnimationFrame(() => result.current?.focus());
    }
  }
  useEffect(() => {
    setPollMessage("");
    if (!batchId || final) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const deadline = setTimeout(() => {
      controller.abort(); clearTimeout(timer);
      setPollMessage("Automatic checking stopped after 10 minutes. Refresh the batch to check again.");
    }, 600_000);
    async function poll() {
      const version = action.current;
      try {
        if (!actionPending.current) {
          const updated = await tallyApi.batch(batchId!, token, controller.signal);
          if (controller.signal.aborted) return;
          if (!actionPending.current && version === action.current) {
            if (updated.status !== currentBatch.current?.status) updateBatch(updated);
            setPollMessage("");
            if (["POSTED", "FAILED", "REJECTED"].includes(updated.status)) return;
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setPollMessage(error instanceof Error ? error.message : "Could not check the batch.");
      }
      timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    return () => { controller.abort(); clearTimeout(timer); clearTimeout(deadline); };
  }, [batchId, token, updateBatch, final]);
  return <div className="tally-subpanel"><h3>Approval and delivery</h3>
    <div ref={result} tabIndex={-1} aria-live="polite"><p role="status">{message}</p>{batch && <>
      <p>Company: <strong>{batch.company}</strong> · {batch.kind === "masters" ? "Tally setup" : "Book entries"}</p>
      <p className="tally-code">Batch id: {batch.batch_id}</p><p>Content hash: <code>{batch.sha256.slice(0, 12)}</code>. You are approving exactly this content.</p>
      <ul>{batch.summary.items.map((item, index) => <li key={index}>{item.name ? `${item.name} (${item.parent})` : `${item.date} · ${item.party || item.vtype} · ${item.amount ? rupees(paise(item.amount)) : ""}`}{item.flags?.map(flag => <small key={flag}>{flagMessage(flag)}</small>)}</li>)}</ul>
      <p className="chip neutral">{batchStatus(batch)}</p><p>{pollMessage}</p>
      <div className="tally-actions"><button disabled={busy || batch.status !== "PENDING_APPROVAL"} onClick={() => run(async () => { const r = await tallyApi.approve(batch.batch_id, batch.sha256, token); updateBatch({ ...batch, status: r.status }); })}>Approve</button>
      <button disabled={busy || batch.status !== "PENDING_APPROVAL"} onClick={() => run(async () => { const r = await tallyApi.reject(batch.batch_id, token); updateBatch({ ...batch, status: r.status }); })}>Reject</button>
      <button disabled={busy} onClick={() => run(async () => { const [updated] = await Promise.all([tallyApi.batch(batch.batch_id, token), refresh(true)]); selectBatch(updated); })}>Refresh batch status</button></div>
    </>}</div>
    {loading && <TallySkeleton label="Loading batches…" />}
    {error && <p role="status">Could not load staged batches: {error}</p>}
    <details open={!batch || undefined}>
      <summary>Previously staged batches</summary>
      <button disabled={busy || loading} onClick={() => run(() => refresh(true))}>Refresh batch list</button>
      {!!history?.length && <ul>{history.map(item => <li key={item.batch_id}>
        <button disabled={busy} onClick={() => run(async () => selectBatch(await tallyApi.batch(item.batch_id, token)))}>
          {item.company} &middot; {item.summary.count} {item.summary.count === 1 ? "item" : "items"} &middot; {batchStatus(item)} &middot; {item.batch_id.slice(0, 8)}
        </button>
      </li>)}</ul>}
      {history?.length === 0 && <p>No batches found. Stage entries or setup to begin.</p>}
    </details>
  </div>;
}
