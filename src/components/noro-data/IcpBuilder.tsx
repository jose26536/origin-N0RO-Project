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
  const [domainRequired, setDomainRequired] = useState(false), [multiSource, setMultiSource] = useState(false), [confirmPaid, setConfirmPaid] = useState(false);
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
  const inputClass = "rounded border border-stone-700 bg-stone-950 p-2 text-sm";
  return <section className="space-y-4 rounded-xl border border-stone-800 p-5">
    <h2 className="text-xl text-white">Build an ideal customer profile</h2>
    <p className="text-sm text-stone-400">Choose criteria supported by stored company evidence. Missing fields cannot qualify a company.</p>
    <form className="flex flex-wrap gap-3" onSubmit={event => { event.preventDefault(); void perform(async () => {
      const data = await call("leads/icps", { name, filters: { ...(country ? { country } : {}), ...(industry ? { industry } : {}), ...(role ? { peopleRole: role } : {}), domainRequired, multiSource }, limit: 10 });
      const icp = data.icp as SavedIcp;
      setIcps(rows => rows.some(row => row.id === icp.id) ? rows : [...rows, icp]); setSelected(icp.id); setCompanies([]); setMessage("ICP saved.");
    }); }}>
      <label className="grid gap-1">Profile name<input required maxLength={80} className={inputClass} value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="grid gap-1">Country code<input maxLength={2} placeholder="US" className={inputClass} value={country} onChange={e => setCountry(e.target.value.toUpperCase())} /></label>
      <label className="grid gap-1">Industry<input maxLength={120} placeholder="Software" className={inputClass} value={industry} onChange={e => setIndustry(e.target.value)} /></label>
      <label className="grid gap-1">People role<input maxLength={120} placeholder="CTO" className={inputClass} value={role} onChange={e => setRole(e.target.value)} /></label>
      <label><input type="checkbox" checked={domainRequired} onChange={e => setDomainRequired(e.target.checked)} /> Domain recorded</label>
      <label><input type="checkbox" checked={multiSource} onChange={e => setMultiSource(e.target.checked)} /> Multiple sources</label>
      <button disabled={busy} className={inputClass}>Save ICP</button>
    </form>
    <div className="flex flex-wrap gap-3">
      <label>Saved ICP <select className={inputClass} value={selected} onChange={e => { setSelected(e.target.value); setCompanies([]); }}><option value="">Select a profile</option>{icps.map(icp => <option key={icp.id} value={icp.id}>{icp.name}</option>)}</select></label>
      <button disabled={busy || !selected} className={inputClass} onClick={() => void perform(() => discover())}>Discover companies</button>
      <button disabled={busy || !selected || !companies.length} className={inputClass} onClick={() => void perform(() => discover({ save: true }))}>Save qualified companies</button>
    </div>
    <label className="block text-sm"><input type="checkbox" checked={confirmPaid} onChange={e => setConfirmPaid(e.target.checked)} /> Allow customer-funded provider calls for the selected company/person. Balance and access checks still apply.</label>
    <p role="status" className="text-sm text-stone-400">{message}</p>
    {companies.map(company => <article key={company.id} className="space-y-2 border-t border-stone-800 pt-3">
      <h3 className="text-white">#{company.rank} {company.name}</h3>
      <p className="text-sm">Confidence score: {company.score}. {company.reasons.join("; ")}</p>
      <p className="text-sm text-stone-400">Sources: {company.sources.join(", ") || "Unknown"}. Observed: {company.freshness || "Unknown"}. {company.uncertainty.join("; ")}</p>
      <button disabled={busy} className={inputClass} onClick={() => void perform(() => discover({ companyId: company.id, includePeople: true, confirmPaid }))}>Find people</button>
      <p className="text-sm">People: {company.peopleDiscovery.STATUS} — {company.peopleDiscovery.reason}. Enrichment: {company.enrichment.STATUS} {company.enrichment.reason}. Registry verification: {company.verification.STATUS}.</p>
      <a className="text-sm text-violet-300" href="/verify">Open NORO Verify for a fresh registry check</a>
      {company.people.map(person => <div key={person.id} className="space-y-2 pl-3 text-sm">
        <p>{person.name} — {person.title ?? "Role unknown"}. Email: {person.email ?? "Unknown"}. Phone: {person.phone ?? "Unknown"}. Contact deliverability: {person.contactVerification.deliverability}.</p>
        <button disabled={busy || !confirmPaid} className={inputClass} onClick={() => void perform(() => discover({ companyId: company.id, includePeople: true, enrich: true, personId: person.id, confirmPaid }))}>Enrich this person</button>
        <button disabled={busy} className={inputClass} onClick={() => void perform(() => discover({ companyId: company.id, includePeople: true, save: true, confirmPaid }))}>Save company and people</button>
      </div>)}
    </article>)}
  </section>;
}
