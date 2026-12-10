"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { tallyApi } from "../../lib/tallyApi";
import { useTally } from "./TallyContext";
import { TallySkeleton } from "./TallySkeleton";

export function BridgePanel({ token, company, children }: { token: string; company: string; children: ReactNode }) {
  const { pairing, setPairing, run, busy, bridges: bridgeList } = useTally();
  const code = pairing?.code;
  const { data: bridges, refresh, loading, error } = bridgeList;
  const [site, setSite] = useState("<this site>");
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => { setSite(window.location.origin); }, []);
  return <section className="panel tally-step"><h2>Connect your Tally</h2><p>A bridge is a small program on your Tally computer. It collects only the content you approve here.</p>
    <ol><li>In Tally, open F1 Help &gt; Settings &gt; Advanced Configuration. Turn on the HTTP port and use port 9000. Keep your company open.</li>
    <li>Download the bridge from <code>apps/tally-bridge</code> in the Kosh AI repository onto that computer. Python must be installed.</li>
    <li>Create a pairing code below, then run <code className="tally-code">python tally_bridge.py pair --api {site} --code &lt;code&gt;</code>Replace &lt;code&gt; with your pairing code.</li>
    <li>Run <code>python tally_bridge.py run</code>. Keep it running to collect approved entries.</li></ol>
    {children}
    {token && <>
      <div className="tally-actions">
        <button disabled={busy || !company.trim() || !!code} onClick={() => run(async () => {
          const response = await tallyApi.createBridge(company.trim(), token);
          setPairing({ code: response.pairing_code, expiresAt: Date.now() + response.expires_in_s * 1000 });
          await refresh(true);
          return "Pairing code created. Copy it now; it is shown only in this tab.";
        }, result)}>Create pairing code</button>
        <button disabled={busy || loading} onClick={() => run(async () => { await refresh(true); return ""; })}>Refresh bridges</button>
      </div>
      <div ref={result} tabIndex={-1} aria-live="polite">{code && <>
        <p>Single-use code &middot; expires in 15 minutes. Treat it like a password.</p><code className="tally-code">{code}</code>
        <div className="tally-actions">
          <button disabled={busy} onClick={() => run(async () => { await navigator.clipboard.writeText(code); return "Pairing code copied."; }, result)}>Copy pairing code</button>
          <button disabled={busy} onClick={() => setPairing(undefined)}>Hide code</button>
        </div>
      </>}</div>
      {loading && <TallySkeleton label="Loading bridges…" />}
      {error && <p role="status">Could not load bridges: {error}</p>}
      {!!bridges?.length && <ul className="tally-list">{bridges.map(bridge => <li key={bridge.bridge_id}>
        <strong>{bridge.company}</strong> &middot; {bridge.revoked ? "Revoked" : bridge.paired ? "Paired" : "Waiting for pairing"}
        <small>{bridge.host || "Computer not paired"} &middot; Last seen: {bridge.last_seen ? new Date(bridge.last_seen).toLocaleString() : "Never"}</small>
        <button disabled={busy || bridge.revoked} onClick={() => run(async () => {
          await tallyApi.revokeBridge(bridge.bridge_id, token);
          setPairing(undefined);
          await refresh(true);
          return "Bridge revoked. It can no longer collect entries.";
        }, result)}>Revoke<span className="sr-only"> bridge {bridge.bridge_id}</span></button>
      </li>)}</ul>}
      {bridges?.length === 0 && company.trim() && <p>No bridges yet. Create a pairing code to connect your Tally computer.</p>}
    </>}
  </section>;
}
