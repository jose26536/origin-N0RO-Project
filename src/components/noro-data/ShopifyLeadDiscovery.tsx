'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, RotateCcw, Search, Store, X } from 'lucide-react';
import { EmptyPanel, PageHeader, StatusBadge } from '@/components/n0ro/brand';
import { AuthGate } from './AuthGate';
import type { discoveryProjection, DiscoveryProfile } from '@/lib/noro-data/commerce/lead-discovery';
type Result = ReturnType<typeof discoveryProjection> & { profile?: DiscoveryProfile | null };
type StoreRow = Result['items'][number];
const dateLabel = (value: unknown) => value && Number.isFinite(Date.parse(String(value))) ? new Date(String(value)).toISOString().slice(0, 16).replace('T', ' ') : 'Unknown';
const IDENTITY_STATUS: Record<string, string> = { REGISTRY_VERIFIED: 'OFFICIAL_SOURCE', WEBSITE_CORROBORATED: 'SINGLE_SOURCE', UNRESOLVED: 'NOT_FOUND', AMBIGUOUS: 'AMBIGUOUS' };
export function ShopifyLeadDiscovery() {
  return (
    <main className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <Link href="/data/leads" className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--fg-3)] hover:text-[var(--fg-1)]"><ArrowLeft className="h-3.5 w-3.5" /> Leads</Link>
      <PageHeader product="leads" eyebrow="Leads · Shopify storefronts" title="Shopify DTC discovery" description="Source-backed storefront observations and company identities. Shopify is a data source. Commercial activity is not buyer intent or revenue growth." />
      <AuthGate product="leads"><Discovery /></AuthGate>
    </main>
  );
}
function Discovery() {
  const [identity, setIdentity] = useState(''), [hasSignals, setHasSignals] = useState(''), [confidence, setConfidence] = useState(''), [retry, setRetry] = useState(0), [detailBusy, setDetailBusy] = useState(false), [detailError, setDetailError] = useState('');
  const [q, setQ] = useState(''), [sort, setSort] = useState('confidence'), [signalType, setSignalType] = useState(''), [offset, setOffset] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Everything below is keyed to the current query, so changing filters clears it without setState in an effect.
  const reqKey = JSON.stringify([q, sort, signalType, offset, identity, hasSignals, confidence, retry]);
  const [settled, setSettled] = useState<{ key: string; error: string; activation: string | null } | null>(null);
  const [pick, setPick] = useState<{ key: string; id: string; detail: { row: StoreRow; profile: DiscoveryProfile | null } } | null>(null);
  const busy = settled?.key !== reqKey;
  const error = (settled?.key === reqKey ? settled.error : '') || detailError;
  const activation = settled?.key === reqKey ? settled.activation : null;
  const selected = pick?.key === reqKey ? pick.id : null;
  const detail = pick?.key === reqKey ? pick.detail : null;
  useEffect(() => { const c = new AbortController();
    const params = new URLSearchParams({ q, sort, signalType, offset: String(offset), identity, hasSignals, confidence });
    fetch(`/api/noro-data/leads/shopify?${params}`, { signal: c.signal }).then(async r => { const body = await r.json(); if (!r.ok) { const err = Object.assign(Error(body.error ?? 'Discovery unavailable'), { activation: r.status === 402 ? (body.activation as string) : null }); throw err; } setResult(body.data); setSettled({ key: reqKey, error: '', activation: null }); }).catch((e: Error & { activation?: string | null }) => { if (!c.signal.aborted) { setResult(null); setSettled({ key: reqKey, error: e.message, activation: e.activation ?? null }); } });
    return () => c.abort();
  }, [reqKey, q, sort, signalType, offset, identity, hasSignals, confidence]);
  const control = 'n-select !h-9 !w-auto text-[12.5px]';
  const exportParams = new URLSearchParams({ q, sort, signalType, offset: String(offset), identity, hasSignals, confidence, format: 'csv' });
  async function inspectStore(id: string) {
    if (selected === id) { setPick(null); return; }
    setDetailBusy(true); setDetailError('');
    try {
      const response = await fetch(`/api/noro-data/leads/shopify?storeId=${encodeURIComponent(id)}`);
      const body = await response.json();
      if (!response.ok || !body.data?.items?.some((row: { id: string }) => row.id === id)) throw Error(body.error ?? 'Store evidence unavailable');
      setPick({ key: reqKey, id, detail: { row: body.data.items.find((row: StoreRow) => row.id === id), profile: body.data.profile ?? null } });
    } catch (e) { setDetailError(e instanceof Error ? e.message : 'Store evidence unavailable'); } finally { setDetailBusy(false); }
  }
  const selectedRow = result?.items.find(r => r.id === selected);
  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-3)]" />
          <input aria-label="Search Shopify storefronts" placeholder="Search store or domain" value={q} onChange={e => { setQ(e.target.value); setOffset(0); }} className="n-input pl-9" />
        </label>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Order storefronts" value={sort} onChange={e => { setSort(e.target.value); setOffset(0); }} className={control}><option value="confidence">Sort: signal confidence</option><option value="severity">Sort: signal severity</option><option value="newest">Sort: last observed</option><option value="name">Sort: name</option><option value="activity">Sort: active signal count</option></select>
          <select aria-label="Observed signal" value={signalType} onChange={e => { setSignalType(e.target.value); setOffset(0); }} className={control}><option value="">All observed signals</option>{['CATALOG_EXPANSION', 'CATALOG_CONTRACTION', 'PRODUCT_LAUNCH_ACTIVITY', 'PRICING_ACTIVITY', 'DISCOUNT_ACTIVITY', 'TECHNOLOGY_CHANGE', 'HIGH_CHANGE_ACTIVITY', 'STORE_ACTIVITY_ACCELERATION'].map(t => <option key={t} value={t}>{t.replaceAll('_', ' ').toLowerCase()}</option>)}</select>
          <select aria-label="Company identity" value={identity} className={control} onChange={e => { setIdentity(e.target.value); setOffset(0); }}><option value="">All company identities</option><option value="WEBSITE_CORROBORATED">Website-corroborated operator</option><option value="REGISTRY_VERIFIED">Registry-verified company</option><option value="UNRESOLVED">Company unresolved</option><option value="AMBIGUOUS">Ambiguous company</option></select>
          <select aria-label="Signal coverage" value={hasSignals} className={control} onChange={e => { setHasSignals(e.target.value); setOffset(0); }}><option value="">All storefronts</option><option value="true">With active signals</option><option value="false">Without active signals</option></select>
          <select aria-label="Signal confidence" value={confidence} className={control} onChange={e => { setConfidence(e.target.value); setOffset(0); }}><option value="">All confidence levels</option>{['LOW', 'MEDIUM', 'HIGH'].map(v => <option key={v} value={v}>{v.toLowerCase()}</option>)}</select>
        </div>
      </div>

      {error ? (
        <div role="alert" className={`n-notice ${activation ? 'n-notice--warn' : 'n-notice--error'} flex flex-wrap items-center justify-between gap-3`}>
          <span>{error}</span>
          <span className="flex gap-2">
            {activation ? <Link href={activation} className="n-btn n-btn--light n-btn--sm">Activate N0RO Leads</Link> : null}
            <button className="n-btn n-btn--secondary n-btn--sm" onClick={() => { setDetailError(''); setRetry(n => n + 1); }}><RotateCcw className="h-3.5 w-3.5" /> Retry</button>
          </span>
        </div>
      ) : null}

      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] text-[var(--fg-3)]"><span className="n-mono text-[var(--fg-1)]">{result.total.toLocaleString('en-US')}</span> matching storefronts · qualification score unavailable — ordering preserves factual confidence/severity and does not estimate buying intent.</p>
          {!busy && !error && result.items.length ? <a href={`/api/noro-data/leads/shopify?${exportParams}`} download="noro-shopify-leads.csv" className="n-btn n-btn--secondary n-btn--sm"><Download className="h-3.5 w-3.5" /> Export page as CSV</a> : null}
        </div>
      ) : null}

      {busy ? <div role="status" aria-label="Loading persisted observations" className="grid gap-2">{[0, 1, 2, 3, 4].map(i => <span key={i} className="n-skel h-12" />)}</div> : null}
      {!busy && !error && !result?.items.length ? <EmptyPanel icon={<Store className="h-4 w-4" />} title="No storefronts match this view" body="Clear filters to check this account’s published records." /> : null}

      {!busy && result?.items.length ? (
        <div className={`grid gap-5 ${selected ? 'xl:grid-cols-[minmax(0,1fr)_420px]' : ''}`}>
          <div className="n-table-wrap self-start">
            <table className="n-table min-w-[620px]">
              <thead><tr><th>Storefront</th><th>Company identity</th><th>Signals</th><th>Confidence</th><th>Observed</th></tr></thead>
              <tbody>
                {result.items.map(row => (
                  <tr key={row.id} data-selected={selected === row.id ? 'true' : 'false'} className="cursor-pointer data-[selected=true]:bg-[#00D9FF]/[0.05]" onClick={() => void inspectStore(row.id)}>
                    <td>
                      <button type="button" disabled={detailBusy} className="text-left" aria-label={`Inspect ${row.name || row.domain}`}>
                        <span className="n-cell-strong block">{row.name || row.domain}</span>
                        <span className="n-mono block text-[11px] text-[var(--fg-3)]">{row.canonicalDomain ?? row.domain} · {row.platform}</span>
                      </button>
                    </td>
                    <td>
                      <StatusBadge status={IDENTITY_STATUS[row.identityStatus] ?? 'NOT_FOUND'} label={row.identityStatus.replaceAll('_', ' ').toLowerCase()} />
                      <span className="mt-1 block max-w-[220px] truncate text-[12px] text-[var(--fg-3)]">{row.companyName ?? 'Company unresolved'}</span>
                    </td>
                    <td className="n-mono tabular-nums">{row.signals.length}</td>
                    <td>{row.confidence ? <StatusBadge status={row.confidence} /> : <span className="text-[var(--fg-4)]">Unknown</span>}</td>
                    <td className="n-mono whitespace-nowrap text-[12px]" title={dateLabel(row.lastObservedAt)}>{dateLabel(row.lastObservedAt).slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected && detail && selectedRow ? (
            <aside className="n-panel self-start xl:sticky xl:top-20">
              <div className="n-panel__head">
                <div className="min-w-0"><p className="n-panel__title truncate">{selectedRow.name || selectedRow.domain}</p><p className="n-mono truncate text-[11px] text-[var(--fg-3)]">{selectedRow.canonicalDomain ?? selectedRow.domain}</p></div>
                <button type="button" aria-label="Close profile" className="grid h-7 w-7 place-items-center rounded-md text-[var(--fg-3)] hover:bg-white/5" onClick={() => setPick(null)}><X className="h-4 w-4" /></button>
              </div>
              <div className="max-h-[calc(100dvh-160px)] overflow-y-auto p-5"><StoreProfile row={detail.row} profile={detail.profile} /></div>
            </aside>
          ) : null}
        </div>
      ) : null}
      {detailBusy ? <p role="status" className="n-small">Loading source-backed profile…</p> : null}

      {result && result.total > 25 ? (
        <nav aria-label="Discovery pagination" className="flex items-center gap-2">
          <button className="n-btn n-btn--secondary n-btn--sm" disabled={busy || offset === 0} onClick={() => setOffset(n => Math.max(0, n - 25))}>Previous</button>
          <span className="n-mono text-[12px] text-[var(--fg-3)]">Page {offset / 25 + 1}</span>
          <button className="n-btn n-btn--secondary n-btn--sm" disabled={busy || !result || offset + 25 >= result.total} onClick={() => setOffset(n => n + 25)}>Next</button>
        </nav>
      ) : null}
    </div>
  );
}

function StoreProfile({ row, profile }: { row: StoreRow; profile: DiscoveryProfile | null }) {
  const facts: [string, string | number][] = [
    ['Storefront verification', profile?.verification.status?.replaceAll('_', ' ').toLowerCase() ?? 'Not available in this publication'],
    ['Verified observation', dateLabel(profile?.verification.observedAt)],
    ['Catalog products observed', profile?.catalog.productCount ?? 'Unknown'],
    ['Catalog completeness', profile?.catalog.completeness ?? 'Unknown'],
    ['Collector', profile?.catalog.provider ?? 'Unknown'],
    ['Company identity', row.identityStatus.replaceAll('_', ' ').toLowerCase()],
  ];
  return (
    <div className="space-y-6" aria-label={`Store profile ${row.canonicalDomain ?? row.domain}`}>
      <section>
        <p className="n-eyebrow">Storefront & company evidence</p>
        <dl className="mt-3 space-y-2 text-[12.5px]">
          {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-[var(--fg-4)]">{k}</dt><dd className="break-all text-right text-[var(--fg-2)]">{v}</dd></div>)}
        </dl>
        <p className="n-small mt-3">Catalog counts describe a stored observation, not current inventory or sales. Website corroboration is not legal registry verification.</p>
      </section>
      <section>
        <p className="n-eyebrow">Observed commercial signals</p>
        {row.signals.length ? (
          <ol className="n-timeline mt-4" style={{ ['--accent' as string]: '#00D9FF' }}>
            {row.signals.map(s => (
              <li key={s.signalId} className="n-timeline__item">
                <span className="n-timeline__dot" />
                <p className="text-[13px] font-medium capitalize">{s.signalType.replaceAll('_', ' ').toLowerCase()}</p>
                <p className="n-mono text-[11px] text-[var(--fg-3)]">{dateLabel(s.windowStart)} → {dateLabel(s.windowEnd)} · conf. {s.confidence.toLowerCase()} · sev. {s.severity.toLowerCase()}</p>
                <ul className="mt-1.5 space-y-1 text-[12.5px] text-[var(--fg-2)]">{s.explanationFacts.map((fact, i) => <li key={i}>{fact}</li>)}</ul>
                <details className="mt-1.5"><summary className="cursor-pointer text-[11.5px] text-[var(--fg-3)]">Evidence references ({s.evidenceIds.length})</summary><p className="n-mono break-all text-[10.5px] text-[var(--fg-4)]">{s.evidenceIds.join(', ')}</p></details>
              </li>
            ))}
          </ol>
        ) : <p className="n-small mt-3">No active supported signal. A baseline observation is not a merchant launch.</p>}
      </section>
      <section>
        <p className="n-eyebrow">Original sources</p>
        <ul className="mt-3 space-y-3">
          {profile?.evidence.map(e => (
            <li key={`${e.kind}:${e.id}`} className="text-[12px]">
              <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="n-link block break-all">{e.sourceUrl} ↗</a>
              <p className="mt-0.5 text-[var(--fg-3)]">{e.kind.replaceAll('_', ' ').toLowerCase()} · observed {dateLabel(e.observedAt)}</p>
              <details><summary className="cursor-pointer text-[11px] text-[var(--fg-4)]">Source hash & reference</summary><p className="n-mono break-all text-[10.5px] text-[var(--fg-4)]">{e.contentHash} · {e.id}</p></details>
            </li>
          ))}
          {row.sourceUrls.map(url => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer" className="n-link block break-all text-[12px]">{url} ↗</a></li>)}
        </ul>
      </section>
      {row.limitations.length ? (
        <section className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3.5">
          <p className="n-eyebrow">Limitations</p>
          <ul className="mt-2 space-y-1 text-[12px] text-[var(--fg-3)]">{row.limitations.map(t => <li key={t}>— {t}</li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
