"use client";
import { useCallback, useEffect, useState } from "react";

type Record_ = { id: string; recipient: string; from: string; subject: string; body: string; digest: string; status: string; deliveryState: string; approvedAt: string | null; providerMessageId: string | null; acceptedAt: string | null; error: string | null; delivery: { lastEvent: string | null; checkedAt: string | null; error: string | null }; receipt: { confirmedAt: string } | null; senderCheck: { method: string; passed: boolean; blockers: string[]; warnings: string[] } | null };
type Status = { config: { blockers: string[]; recipient: string | null; from: string | null; postalAddressConfigured: boolean }; record: Record_ | null; usedByAnotherAccount: boolean };
const endpoint = "/api/v1/noro-data/outreach/test-delivery";

/** Plain-language copy for refusal codes the delivery API returns. Unknown codes are shown as-is. */
const NOTE_COPY: Record<string, string> = {
  test_delivery_operator_only: "Only N0RO operator accounts can send the delivery test. Nothing was sent.",
  unavailable: "The delivery test is unavailable right now. Nothing was sent.",
};

export function TestDeliveryPanel() {
  const [status, setStatus] = useState<Status | null>(null), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [approve, setApprove] = useState(false), [execute, setExecute] = useState(false), [received, setReceived] = useState(false);
  const fetchStatus = useCallback(async () => { const r = await fetch(endpoint, { cache: "no-store" }); const j = await r.json(); if (!r.ok) throw Error(j.code || "unavailable"); return j.data as Status; }, []);
  useEffect(() => { let live = true; fetchStatus().then(s => { if (live) setStatus(s); }, e => { if (live) setNote(e.message); }); return () => { live = false; }; }, [fetchStatus]);
  async function post(action: string, input: Record<string, unknown> = {}) {
    setBusy(true); setNote("");
    try { const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...input }) }); const j = await r.json(); if (!r.ok) setNote(j.code || j.errors?.[0]?.code || "Action refused"); setStatus(await fetchStatus()); }
    catch (e) { setNote(e instanceof Error ? e.message : "Action failed"); } finally { setBusy(false); setApprove(false); setExecute(false); }
  }
  const r = status?.record;
  return <section className="mx-auto w-full max-w-[880px] space-y-5 px-4 py-6 text-[13px] sm:px-8 sm:py-8">
    <div><p className="n-eyebrow">Operator · Outreach</p><h1 className="n-page-title mt-2">Email delivery test</h1></div>
    <p className="text-[var(--fg-3)]">One message, to the inbox the owner configured for testing. This is not outreach and cannot target a researched contact. The provider is called at most once and never retried.</p>
    {status && status.config.blockers.length > 0 && <p data-testid="td-blockers" className="n-notice n-notice--warn">Not configured: {status.config.blockers.join(", ")}</p>}
    {status?.usedByAnotherAccount && <p className="n-notice n-notice--warn">The single test belongs to another operator account.</p>}
    {!r && status && <button data-testid="td-prepare" disabled={busy || status.config.blockers.length > 0} onClick={() => void post("prepare")} className="n-btn n-btn--secondary n-btn--sm">Prepare test message</button>}
    {r && <article data-testid="td-preview" className="n-panel space-y-3 p-5">
      <dl className="grid grid-cols-[7rem_1fr] gap-1">
        <dt className="text-[var(--fg-3)]">Recipient</dt><dd data-testid="td-recipient">{r.recipient}</dd>
        <dt className="text-[var(--fg-3)]">Sender</dt><dd data-testid="td-from">{r.from}</dd>
        <dt className="text-[var(--fg-3)]">Subject</dt><dd data-testid="td-subject">{r.subject}</dd>
        <dt className="text-[var(--fg-3)]">Status</dt><dd data-testid="td-state">{r.deliveryState}{r.error ? ` · ${r.error}` : ""}</dd>
      </dl>
      <pre data-testid="td-body" className="n-code !whitespace-pre-wrap">{r.body}</pre>
      <p className="text-[12px] text-[var(--fg-3)]">Approval digest {r.digest.slice(0, 16)}…</p>
      {r.senderCheck && <p className="text-[12px] text-[var(--fg-3)]">Sender check ({r.senderCheck.method}): {r.senderCheck.passed ? "passed" : r.senderCheck.blockers.join(", ")}{r.senderCheck.warnings.length ? ` · ${r.senderCheck.warnings.join(", ")}` : ""}</p>}
      {r.status === "PREPARED" && <div className="space-y-2">
        <label className="flex items-start gap-2.5 text-[13px] text-[var(--fg-2)]"><input className="n-check mt-0.5" data-testid="td-approve-check" type="checkbox" checked={approve} onChange={e => setApprove(e.target.checked)} />I approve sending exactly this message to exactly this recipient.</label>
        <button data-testid="td-approve" disabled={busy || !approve} onClick={() => void post("approve", { id: r.id, digest: r.digest, confirm: true })} className="n-btn n-btn--secondary n-btn--sm">Approve</button>
      </div>}
      {r.status === "APPROVED" && <div className="space-y-2">
        <label className="flex items-start gap-2.5 text-[13px] text-[var(--fg-2)]"><input className="n-check mt-0.5" data-testid="td-send-check" type="checkbox" checked={execute} onChange={e => setExecute(e.target.checked)} />Send now. This uses the one allowed test message.</label>
        <button data-testid="td-send" disabled={busy || !execute} onClick={() => void post("send", { id: r.id, execute: true })} className="n-btn n-btn--secondary n-btn--sm">Send test message</button>
      </div>}
      {r.status === "PROVIDER_ACCEPTED" && <div className="space-y-2">
        <p>Provider message id: <code data-testid="td-provider-id">{r.providerMessageId}</code>. Provider event: {r.delivery.lastEvent ?? "not checked"}{r.delivery.error ? ` (${r.delivery.error})` : ""}</p>
        <button data-testid="td-refresh" disabled={busy} onClick={() => void post("refresh", { id: r.id })} className="n-btn n-btn--secondary n-btn--sm">Check provider delivery status</button>
        {!r.receipt && <><label className="flex items-start gap-2.5 text-[13px] text-[var(--fg-2)]"><input className="n-check mt-0.5" data-testid="td-receipt-check" type="checkbox" checked={received} onChange={e => setReceived(e.target.checked)} />I can see this message in the recipient inbox.</label>
        <button data-testid="td-confirm" disabled={busy || !received} onClick={() => void post("confirm_receipt", { id: r.id, confirm: true })} className="n-btn n-btn--secondary n-btn--sm">Confirm inbox receipt</button></>}
      </div>}
    </article>}
    {note && <p data-testid="td-note" className="n-notice n-notice--warn">{NOTE_COPY[note] ?? note}</p>}
  </section>;
}
