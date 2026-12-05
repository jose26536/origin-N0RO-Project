"use client";
import { useEffect, useState } from "react";
import type { SavedIcp } from "@/lib/noro-data/leads/icp";
import type { LeadPerson } from "@/lib/noro-data/leads/discover";
import { useNoroSession } from "./session";

type Company = { id: string; name: string; score: number; rank: number; reasons: string[]; uncertainty: string[]; freshness: string; sources: string[]; people: LeadPerson[]; peopleDiscovery: { STATUS: string; reason: string }; enrichment: { STATUS: string; reason?: string }; verification: { STATUS: string } };
export function IcpBuilder() {
  const { post } = useNoroSession();
  const [icps, setIcps] = useState<SavedIcp[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("My ICP"), [country, setCountry] = useState(""), [industry, setIndustry] = useState(""), [role, setRole] = useState("");
  const [domainRequired, setDomainRequired] = useState(false), [multiSource, setMultiSource] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function call(resource: string, input: Record<string, unknown>, method = "POST") {
    const response = await post({ action: "intel", resource, method, input });
    const result = response.result as { ok?: boolean; message?: string; data?: Record<string, unknown> } | undefined;
    if (!response.ok || !result?.ok) throw new Error(result?.message || "Leads request unavailable");
    return result.data ?? {};
  }
  useEffect(() => { let active = true; void call("leads/icps", {}, "GET").then(data => { if (active) setIcps(data.icps as SavedIcp[]); }).catch(error => { if (active) setMessage(String(error.message)); }); return () => { active = false; }; }, [post]); // eslint-disable-line react-hooks/exhaustive-deps
  async function perform(fn: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await fn(); } catch (error) { setMessage(error instanceof Error ? error.message : "Request unavailable"); } finally { setBusy(false); }
  }
  async function discover(extra: Record<string, unknown> = {}) {
    const data = await call("leads/discover", { icpId: selected, ...extra });
    setCompanies(data.companies as Company[]);
    setMessage(data.savedListId ? "Qualified results saved to your Leads list." : (data.companies as Company[]).length ? "Qualified results use stored evidence. Review uncertainty before acting." : "No stored companies match this ICP.");
  }
  return <section className="space-y-5">
    <div>
      <p className="n-eyebrow">Ideal customer profile</p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--fg-3)]">Criteria must be supported by stored evidence. Missing fields cannot qualify a company.</p>
    </div>
    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void perform(async () => {
      const data = await call("leads/icps", { name, filters: { ...(country ? { country } : {}), ...(industry ? { industry } : {}), ...(role ? { peopleRole: role } : {}), domainRequired, multiSource }, limit: 10 });
      const icp = data.icp as SavedIcp;
      setIcps(rows => rows.some(row => row.id === icp.id) ? rows : [...rows, icp]); setSelected(icp.id); setCompanies([]); setMessage("ICP saved.");
    }); }}>
      <label className="n-label">Profile name<input required maxLength={80} className="n-input" value={name} onChange={e => setName(e.target.value)} /></label>
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <label className="n-label">Country<input maxLength={2} placeholder="US" className="n-input n-mono uppercase" value={country} onChange={e => setCountry(e.target.value.toUpperCase())} /></label>
        <label className="n-label">Industry<input maxLength={120} placeholder="Software" className="n-input" value={industry} onChange={e => setIndustry(e.target.value)} /></label>
      </div>
      <label className="n-label">People role<input maxLength={120} placeholder="CTO" className="n-input" value={role} onChange={e => setRole(e.target.value)} /></label>
      <div className="grid gap-2 rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3">
        <p className="n-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-4)]">Evidence requirements</p>
        <label className="n-check"><input type="checkbox" checked={domainRequired} onChange={e => setDomainRequired(e.target.checked)} /> Domain recorded</label>
        <label className="n-check"><input type="checkbox" checked={multiSource} onChange={e => setMultiSource(e.target.checked)} /> Multiple sources</label>
      </div>
      <button disabled={busy} className="n-btn n-btn--secondary w-full">Save ICP</button>
    </form>
    <div className="grid gap-2 border-t border-[var(--line-1)] pt-5">
      <label className="n-label">Saved ICP<select className="n-select" value={selected} onChange={e => { setSelected(e.target.value); setCompanies([]); }}><option value="">Select a profile</option>{icps.map(icp => <option key={icp.id} value={icp.id}>{icp.name}</option>)}</select></label>
      <button disabled={busy || !selected} className="n-btn n-btn--primary w-full" onClick={() => void perform(() => discover())}>Discover companies</button>
      <button disabled={busy || !selected || !companies.length} className="n-btn n-btn--ghost n-btn--sm w-full" onClick={() => void perform(() => discover({ save: true }))}>Save qualified companies</button>
    </div>
    {message ? <p role="status" className="n-notice text-[12.5px]">{message}</p> : <p role="status" className="sr-only" />}
    {companies.length ? <div className="space-y-2.5">
      <p className="n-eyebrow">ICP matches · {companies.length}</p>
      {companies.map(company => <article key={company.id} className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[13.5px] font-semibold"><span className="n-mono mr-1.5 text-[11px] text-[var(--fg-4)]">#{company.rank}</span>{company.name}</h3>
          <span className="n-mono text-[11px] text-[var(--fg-2)]">{company.score}</span>
        </div>
        <p className="mt-1.5 text-[12px] text-[var(--fg-2)]">{company.reasons.join(" · ")}</p>
        <p className="n-mono mt-1.5 text-[10.5px] text-[var(--fg-4)]">{company.sources.join(", ") || "Sources unknown"} · {company.freshness || "Observed date unknown"}</p>
        {company.uncertainty.length ? <p className="mt-1.5 text-[11.5px] text-[#f3d79b]">{company.uncertainty.join(" · ")}</p> : null}
        <p className="mt-2 text-[11.5px] text-[var(--fg-3)]">People: {company.peopleDiscovery.STATUS} — {company.peopleDiscovery.reason}. Enrichment: {company.enrichment.STATUS} {company.enrichment.reason}. Registry verification: {company.verification.STATUS}.</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button disabled={busy} className="n-btn n-btn--secondary n-btn--sm" onClick={() => void perform(() => discover({ companyId: company.id, includePeople: true }))}>Show stored people</button>
          <a className="n-btn n-btn--ghost n-btn--sm" href="/verify">Verify in registry</a>
        </div>
        {company.people.map(person => <div key={person.id} className="mt-2.5 space-y-1.5 border-l border-[var(--line-2)] pl-3 text-[12px] text-[var(--fg-2)]">
          <p>{person.name} — {person.title ?? "Role unknown"}. Email: {person.email ?? "Unknown"}. Phone: {person.phone ?? "Unknown"}. Contact deliverability: {person.contactVerification.deliverability}.</p>
          <button disabled={busy} className="n-btn n-btn--ghost n-btn--sm" onClick={() => void perform(() => discover({ companyId: company.id, includePeople: true, save: true }))}>Save company and people</button>
        </div>)}
      </article>)}
    </div> : null}
  </section>;
}
