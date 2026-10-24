'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGate } from './AuthGate';
import type { discoveryProjection, DiscoveryProfile } from '@/lib/noro-data/commerce/lead-discovery';
type Result = ReturnType<typeof discoveryProjection> & { profile?: DiscoveryProfile | null };
type StoreRow = Result['items'][number];
const dateLabel = (value: unknown) => value && Number.isFinite(Date.parse(String(value))) ? new Date(String(value)).toLocaleString() : 'Unknown';
export function ShopifyLeadDiscovery() { return <AuthGate product="leads"><Discovery /></AuthGate>; }
function Discovery() {
  const [identity, setIdentity] = useState(''), [hasSignals, setHasSignals] = useState(''), [confidence, setConfidence] = useState(''), [retry, setRetry] = useState(0), [detail, setDetail] = useState<{ row: StoreRow; profile: DiscoveryProfile | null } | null>(null), [detailBusy, setDetailBusy] = useState(false);
  const [q, setQ] = useState(''), [sort, setSort] = useState('confidence'), [signalType, setSignalType] = useState(''), [offset, setOffset] = useState(0);
  const [result, setResult] = useState<Result | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(true), [selected, setSelected] = useState<string | null>(null), [activation, setActivation] = useState<string | null>(null);
  useEffect(() => { const c = new AbortController(); setBusy(true); setError(''); setActivation(null); setSelected(null); setDetail(null);
    const params = new URLSearchParams({ q, sort, signalType, offset: String(offset), identity, hasSignals, confidence });
    fetch(`/api/noro-data/leads/shopify?${params}`, { signal: c.signal }).then(async r => { const body = await r.json(); if (!r.ok) { if (r.status === 402) setActivation(body.activation); throw Error(body.error ?? 'Discovery unavailable'); } setResult(body.data); }).catch(e => { if (!c.signal.aborted) { setError(e.message); setResult(null); } }).finally(() => { if (!c.signal.aborted) setBusy(false); });
    return () => c.abort();
  }, [q, sort, signalType, offset, identity, hasSignals, confidence, retry]);
  const control = 'rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm';
  const exportParams = new URLSearchParams({ q, sort, signalType, offset: String(offset), identity, hasSignals, confidence, format: 'csv' });
  async function inspectStore(id: string) {
    if (selected === id) { setSelected(null); setDetail(null); return; }
    setDetailBusy(true); setError('');
    try {
      const response = await fetch(`/api/noro-data/leads/shopify?storeId=${encodeURIComponent(id)}`);
      const body = await response.json();
      if (!response.ok || !body.data?.items?.some((row: { id: string }) => row.id === id)) throw Error(body.error ?? 'Store evidence unavailable');
      setDetail({ row: body.data.items.find((row: StoreRow) => row.id === id), profile: body.data.profile ?? null }); setSelected(id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Store evidence unavailable'); } finally { setDetailBusy(false); }
  }
  return <section className="mx-auto max-w-6xl space-y-6 px-5 py-10 text-[#f8f9fb]">
    <Link href="/data/leads" className="text-sm text-[#a890ff]">← N0RO Leads</Link>
    <h1 className="text-3xl font-semibold">Shopify DTC discovery</h1>
    <p className="text-sm text-[#aaa6b8]">Source-backed storefront observations and company identities. Shopify is a data source. Commercial activity is not buyer intent or revenue growth.</p>
    <div className="flex flex-wrap gap-3"><input aria-label="Search Shopify storefronts" placeholder="Search store or domain" value={q} onChange={e => { setQ(e.target.value); setOffset(0); }} className={control} /><select aria-label="Order storefronts" value={sort} onChange={e => { setSort(e.target.value); setOffset(0); }} className={control}><option value="confidence">Signal confidence</option><option value="severity">Signal severity</option><option value="newest">Last observed</option><option value="name">Name</option><option value="activity">Active signal count</option></select><select aria-label="Observed signal" value={signalType} onChange={e => { setSignalType(e.target.value); setOffset(0); }} className={control}><option value="">All observed signals</option>{['CATALOG_EXPANSION', 'CATALOG_CONTRACTION', 'PRODUCT_LAUNCH_ACTIVITY', 'PRICING_ACTIVITY', 'DISCOUNT_ACTIVITY', 'TECHNOLOGY_CHANGE', 'HIGH_CHANGE_ACTIVITY', 'STORE_ACTIVITY_ACCELERATION'].map(t => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}</select><select aria-label="Company identity" value={identity} className={control} onChange={e => { setIdentity(e.target.value); setOffset(0); }}><option value="">All company identities</option><option value="WEBSITE_CORROBORATED">Website-corroborated operator</option><option value="REGISTRY_VERIFIED">Registry-verified company</option><option value="UNRESOLVED">Company unresolved</option><option value="AMBIGUOUS">Ambiguous company</option></select><select aria-label="Signal coverage" value={hasSignals} className={control} onChange={e => { setHasSignals(e.target.value); setOffset(0); }}><option value="">All storefronts</option><option value="true">With active signals</option><option value="false">Without active signals</option></select><select aria-label="Signal confidence" value={confidence} className={control} onChange={e => { setConfidence(e.target.value); setOffset(0); }}><option value="">All confidence levels</option>{['LOW', 'MEDIUM', 'HIGH'].map(v => <option key={v} value={v}>{v}</option>)}</select></div>
    {busy && <p role="status">Loading persisted observations…</p>}{error && <div role="alert"><p>{error}</p><button className={control} onClick={() => setRetry(n => n + 1)}>Retry loading</button></div>}{activation && <Link href={activation} className="text-[#a890ff] underline">Activate N0RO Leads</Link>}
    {!busy && !error && !result?.items.length && <p>No storefronts match this view. Clear filters to check this account’s published records.</p>}
    {result && <p className="text-sm text-[#aaa6b8]">{result.total} matching storefronts · Qualification score: unavailable. Ordering preserves factual confidence/severity; it does not estimate buying intent.</p>}
    {!busy && !error && Boolean(result?.items.length) && <a href={`/api/noro-data/leads/shopify?${exportParams}`} download="noro-shopify-leads.csv" className={control}>Export this page as CSV</a>}
    <div className="grid gap-4 md:grid-cols-2">{result?.items.map(row => <article key={row.id} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-5"><h2 className="text-xl">{row.name || row.domain}</h2><p>{row.canonicalDomain ?? row.domain}</p><p className="text-sm">Observed platform: {row.platform} · Company: {row.identityStatus.replaceAll('_', ' ')}</p><p className="text-sm">{row.companyName ?? 'Legal/operating company unresolved'}</p><p className="text-sm">Last observed: {dateLabel(row.lastObservedAt)} · Signal confidence: {row.confidence ?? 'Unknown'} · Severity: {row.severity ?? 'Unknown'}</p><button disabled={detailBusy} className="text-sm text-[#a890ff] underline disabled:opacity-50" onClick={() => void inspectStore(row.id)}>Inspect observed facts and sources</button>{selected === row.id && detail && <StoreProfile row={detail.row} profile={detail.profile} />}</article>)}</div>
    {detailBusy && <p role="status">Loading source-backed profile…</p>}
    <nav aria-label="Discovery pagination" className="flex gap-4"><button className={control} disabled={busy || offset === 0} onClick={() => setOffset(n => Math.max(0, n - 25))}>Previous</button><span>Page {offset / 25 + 1}</span><button className={control} disabled={busy || !result || offset + 25 >= result.total} onClick={() => setOffset(n => n + 25)}>Next</button></nav>
  </section>;
}

function StoreProfile({ row, profile }: { row: StoreRow; profile: DiscoveryProfile | null }) {
  return <div className="space-y-4 border-t border-white/10 pt-4" aria-label={`Store profile ${row.canonicalDomain ?? row.domain}`}>
    <h3 className="font-semibold">Storefront & company evidence</h3>
    <dl className="grid grid-cols-2 gap-2 text-sm"><dt>Storefront verification</dt><dd>{profile?.verification.status?.replaceAll('_', ' ') ?? 'Not available in this publication'}</dd><dt>Verified observation</dt><dd>{dateLabel(profile?.verification.observedAt)}</dd><dt>Catalog products observed</dt><dd>{profile?.catalog.productCount ?? 'Unknown'}</dd><dt>Catalog completeness</dt><dd>{profile?.catalog.completeness ?? 'Unknown'}</dd><dt>Collector</dt><dd className="break-all">{profile?.catalog.provider ?? 'Unknown'}</dd><dt>Company identity</dt><dd>{row.identityStatus.replaceAll('_', ' ')}</dd></dl>
    <p className="text-xs text-[#aaa6b8]">Catalog counts describe a stored observation, not current inventory or sales. Website corroboration is not legal registry verification.</p>
    <h3 className="font-semibold">Observed commercial signals</h3>
    {row.signals.length ? row.signals.map(s => <section key={s.signalId} className="space-y-2 rounded-xl border border-violet-400/20 p-3 text-sm"><h4>{s.signalType.replaceAll('_', ' ')}</h4><p>{dateLabel(s.windowStart)} → {dateLabel(s.windowEnd)}</p><p>Confidence: {s.confidence} · Severity: {s.severity}</p>{s.explanationFacts.map((fact, i) => <p key={i}>{fact}</p>)}<details><summary>Evidence references ({s.evidenceIds.length})</summary><p className="break-all text-xs">{s.evidenceIds.join(', ')}</p></details></section>) : <p className="text-sm">No active supported signal. A baseline observation is not a merchant launch.</p>}
    <h3 className="font-semibold">Open original sources</h3>
    {profile?.evidence.map(e => <div key={`${e.kind}:${e.id}`} className="space-y-1 text-xs"><a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="block break-all text-[#a890ff] underline">{e.sourceUrl}</a><p>{e.kind.replaceAll('_', ' ')} · Observed {dateLabel(e.observedAt)}</p><details><summary>Source hash & reference</summary><p className="break-all">{e.contentHash} · {e.id}</p></details></div>)}
    {row.sourceUrls.map(url => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-[#a890ff] underline">{url}</a>)}
    {row.limitations.map(t => <p key={t} className="text-xs text-[#aaa6b8]">{t}</p>)}
  </div>;
}
