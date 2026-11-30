'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthGate } from './AuthGate';
import { CommerceDiscovery } from './CommerceDiscovery';
import { CommerceSignals } from './CommerceSignals';
import { CommerceProductHistory } from './CommerceProductHistory';
import { CommerceStoreSummary, formatObservedAt } from './CommerceStoreSummary';
import type { Catalog, Product, Change } from '@/lib/noro-data/commerce/types';
type Row = { id: string; storeId?: string; name?: string; domain?: string; current: Catalog | Product; updatedAt?: string; active?: boolean; platform?: string; monitoringStatus?: string; crawlStatus?: string; crawlFailureReason?: string; firstObservedAt?: string; lastObservedAt?: string; nextCrawlAt?: string; domainEntityId?: string; discoveryEvidence?: { id: string; sourceUrl: string; fetchedAt: string; method: string }[] };
type History = { id: string; observedAt: string; complete: boolean; changes: Change[] };
const base = '/api/v1/noro-data/commerce';
function Source({ url }: { url: string | null }) {
  if (!url || !/^https:\/\//i.test(url)) return <span>Source URL unavailable</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer" className="text-[#a890ff] underline">View public source ↗</a>;
}
export function StoreIntelligence({ resource, id, commerce = false }: { resource: 'stores' | 'products'; id?: string; commerce?: boolean }) {
  return <AuthGate product={commerce ? undefined : "intelligence"}><CatalogView resource={resource} id={id} commerce={commerce} /></AuthGate>;
}
function CatalogView({ resource, id, commerce = false }: { resource: 'stores' | 'products'; id?: string; commerce?: boolean }) {
  const root = commerce ? '/commerce' : '/data';
  const [rows, setRows] = useState<Row[]>([]); const [history, setHistory] = useState<History[]>([]);
  const [q, setQ] = useState(''); const [category, setCategory] = useState(''); const [currency, setCurrency] = useState(''); const [minPrice, setMinPrice] = useState(''); const [maxPrice, setMaxPrice] = useState(''); const [sort, setSort] = useState('title');
  const [url, setUrl] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [version, setVersion] = useState(0); const [evidence, setEvidence] = useState('');
  const [offset, setOffset] = useState(0);
  useEffect(() => { setOffset(0); }, [q, category, currency, minPrice, maxPrice, sort]);
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    const params = new URLSearchParams({ q, sort, offset: String(offset) });
    if (category) params.set('category', category); if (currency) params.set('currency', currency); if (minPrice) params.set('minPrice', minPrice); if (maxPrice) params.set('maxPrice', maxPrice);
    fetch(`${base}/${resource}${id ? `/${id}` : ''}?${params}`, { signal: controller.signal }).then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); setRows(Array.isArray(body.data) ? body.data : [body.data]); }).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    if (resource === 'stores' && id) fetch(`${base}/snapshots/${id}`, { signal: controller.signal }).then(r => r.json()).then(body => setHistory(body.data ?? [])).catch(() => {});
    return () => controller.abort();
  }, [resource, id, q, category, currency, minPrice, maxPrice, sort, version, offset]);
  async function ingest(source: string) {
    setBusy(true); setError('');
    try { const response = await fetch(`${base}/stores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: source, refresh: true }) }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setVersion(v => v + 1); }
    catch(e) { setError(e instanceof Error ? e.message : 'Could not ingest'); } finally { setBusy(false); }
  }
  async function inspectEvidence(evidenceId: string) {
    const response = await fetch(`${base}/evidence/${evidenceId}`); const body = await response.json();
    if (!response.ok) { setError(body.error); return; }
    setEvidence(JSON.stringify(body.data, null, 2));
  }
  const inputClass = 'rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white';
  const item = rows[0]; const store = resource === 'stores' && id ? item?.current as Catalog | undefined : undefined;
  const products = store?.products ?? (resource === 'products' ? rows.map(r => r.current as Product) : []);
  return <section className="mx-auto max-w-6xl space-y-6 px-5 py-10 text-[#f8f9fb]">
    <nav className="flex gap-5 text-sm"><Link href={`${root}/stores`}>Stores</Link><Link href={`${root}/products`}>Products</Link>{commerce ? <><Link href="/commerce/signals">Signals</Link><Link href="/commerce">Commerce</Link></> : <Link href="/data/intelligence">Research</Link>}</nav>
    <h1 className="text-3xl font-semibold">{store?.name ?? (id && resource === 'stores' ? item?.name : undefined) ?? (id && resource === 'products' ? products[0]?.title : resource === 'stores' ? 'Store intelligence' : 'Product discovery')}</h1>
    <p className="text-sm text-[#aaa6b8]">Public Shopify catalog observations. Prices shown are the lowest variant price in the source currency. No sales or performance estimates.</p>
    {!id && <form onSubmit={e => e.preventDefault()} className="flex flex-wrap gap-3"><input aria-label="Search" placeholder={`Search ${resource}`} value={q} onChange={e => setQ(e.target.value)} className={inputClass} />{resource === 'products' && <><input aria-label="Category" placeholder="Exact product category" value={category} onChange={e => setCategory(e.target.value)} className={inputClass} /><input aria-label="Currency" placeholder="Currency (USD)" value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} className={inputClass} /><input aria-label="Minimum price" placeholder="Minimum price" value={minPrice} onChange={e => setMinPrice(e.target.value)} className={inputClass} /><input aria-label="Maximum price" placeholder="Maximum price" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} className={inputClass} /><select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)} className={inputClass}><option value="title">Title</option><option value="price_asc">Price ascending</option><option value="price_desc">Price descending</option></select></>}</form>}
    {commerce && resource === 'stores' && !id && <CommerceDiscovery />}
    {resource === 'stores' && !id && <form onSubmit={e => { e.preventDefault(); void ingest(url); }} className="flex flex-wrap gap-3"><input aria-label="Public Shopify store URL" type="url" required value={url} placeholder="https://store.example" onChange={e => setUrl(e.target.value)} className={`${inputClass} grow`} /><button disabled={busy} className={inputClass}>{commerce ? 'Add store' : 'Ingest public store'}</button></form>}
    {error && <p role="alert" className="text-red-300">{error}</p>}{busy && <p role="status">Loading catalog…</p>}
    {id && resource === 'products' && item?.active === false && <p>This product was absent from the last complete crawl. These are its last observed facts.</p>}
    {!busy && !error && !rows.length && <p>No stores or products observed yet. Add a public Shopify store to begin.</p>}
    {resource === 'stores' && !id && <div className="grid gap-4 md:grid-cols-2">{rows.map(row => <article key={row.id} className="rounded-2xl border border-white/10 p-5"><Link href={`${root}/stores/${row.id}`} className="text-xl">{row.name}</Link><p className="text-sm text-[#aaa6b8]">{row.domain}</p><p>{((row.current as Catalog).products?.length ?? 0)} observed products</p><Source url={(row.current as Catalog).url ?? `https://${row.domain}`} /></article>)}</div>}
    {store && <div className="space-y-2"><Source url={store.url ?? `https://${item?.domain}`} />{store.storeEvidenceId && <button onClick={() => void inspectEvidence(store.storeEvidenceId!)} className="block text-sm text-[#a890ff]">Inspect store source evidence</button>}{store.observedAt && <p>Last observed: {formatObservedAt(store.observedAt)} · {store.complete ? 'Complete catalog crawl' : 'Partial crawl; previously observed products retained'}</p>}<button disabled={busy || !store.url} onClick={() => void ingest(store.url)} className={inputClass}>Capture another snapshot</button></div>}
    {commerce && store && <div className="rounded-xl border border-white/10 p-4 text-sm space-y-2"><p>Domain: {item?.domain} · Platform: {item?.platform ?? 'Not observed'}</p><p>Monitoring: {item?.monitoringStatus ?? 'Unknown'} · Crawl: {item?.crawlStatus ?? 'Unknown'}</p><p>First observed: {formatObservedAt(item?.firstObservedAt)} · Last observed: {formatObservedAt(item?.lastObservedAt)}</p><p>Next crawl: {item?.monitoringStatus === 'ACTIVE' && item?.nextCrawlAt ? formatObservedAt(item.nextCrawlAt) : 'Not scheduled (take a snapshot to update)'}</p>{item?.crawlFailureReason && <p>Last failure: {item.crawlFailureReason}</p>}<p className="break-all">Domain entity: {item?.domainEntityId ?? 'Not linked'}</p><p>Technologies: {store.technology?.map(t => t.name).join(', ') || 'Not observed'}</p>{item?.discoveryEvidence?.map(e => <a key={e.id} href={`${base}/discovery-evidence/${e.id}`} target="_blank" rel="noopener noreferrer" className="block text-[#a890ff] underline">Discovery evidence · {e.fetchedAt}</a>)}</div>}
    {commerce && store && <CommerceStoreSummary catalog={store} history={history} />}
    <div className="grid gap-4 md:grid-cols-2">{products.map((p, index) => <article key={p.id} className="space-y-2 rounded-2xl border border-white/10 p-5"><h2 className="text-xl">{resource === 'products' && !id ? <Link href={`${root}/products/${rows[index].id}`}>{p.title}</Link> : store && p.entityId ? <Link href={`${root}/products/${p.entityId}`}>{p.title}</Link> : p.title}</h2><p>{p.price !== null && p.currency ? `${p.price} ${p.currency}` : "Price unavailable — currency not confirmed"}</p>{commerce && id && <><p className="text-sm">Availability: {p.available === undefined ? "Not observed" : p.available ? "Available for sale at observation" : "Not available for sale at observation"}</p><h3>Variants</h3>{p.variants?.length ? p.variants.map(v => <p key={v.id} className="text-sm">{v.title} · {v.price !== null && v.currency ? `${v.price} ${v.currency}` : "Price unavailable"} · Compare-at: {v.compareAtPrice ?? "Not supplied"} · {v.available === undefined ? "Not observed" : v.available ? "Available" : "Unavailable"}</p>) : <p className="text-sm">Variants not observed.</p>}</>}<p className="text-sm text-[#aaa6b8]">{p.category || 'Category not supplied'} · {p.vendor}</p>{id && resource === 'products' && <p className="whitespace-pre-wrap text-sm">{p.description}</p>}<Source url={p.url} /><p className="text-sm">Collections: {p.collections.map(c => c.title).join(', ') || 'None observed'}</p>{id && <button onClick={() => void inspectEvidence(p.evidenceId)} className="block text-sm text-[#a890ff]">Inspect raw source evidence</button>}{id && p.pageEvidenceId && <button onClick={() => void inspectEvidence(p.pageEvidenceId!)} className="block text-sm text-[#a890ff]">Inspect landing-page evidence</button>}</article>)}</div>
    {id && resource === 'products' && item?.storeId && <Link href={`${root}/stores/${item.storeId}`} className="block">View store and history</Link>}
    {!id && <nav aria-label="Results pages" className="flex items-center gap-4"><button disabled={busy || offset === 0} onClick={() => setOffset(n => Math.max(0, n - 50))} className={inputClass}>Previous</button><span>Page {offset / 50 + 1}</span><button disabled={busy || rows.length < 50 || offset >= 10000} onClick={() => setOffset(n => n + 50)} className={inputClass}>Next</button></nav>}
    {!!history.length && <div className="space-y-3"><h2 className="text-xl">Observation history</h2>{history.map(h => <details key={h.id} className="rounded-xl border border-white/10 p-4"><summary>{formatObservedAt(h.observedAt)} · {h.complete ? 'Complete' : 'Partial'} · {h.changes.length} changes</summary><ul>{h.changes.map((c, i) => <li key={i} className="py-2 text-sm">{c.kind.replaceAll('_', ' ')} {c.productId ?? ''}<pre className="max-h-48 overflow-auto whitespace-pre-wrap">{JSON.stringify({ before: c.before, after: c.after }, null, 2)}</pre></li>)}</ul></details>)}</div>}
    {commerce && resource === 'products' && id && <p className="text-sm">First observed: {item?.firstObservedAt ?? 'Not recorded'} · Last observed: {item?.lastObservedAt ?? 'Not recorded'}</p>}
    {commerce && resource === 'products' && id && <CommerceProductHistory id={id} />}
    {commerce && resource === 'stores' && id && <CommerceSignals storeId={id} embedded />}
    {evidence && <details open><summary>Raw evidence</summary><pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-white/5 p-4 text-xs">{evidence}</pre></details>}
  </section>;
}
