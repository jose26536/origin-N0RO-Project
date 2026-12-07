'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Camera, ChevronLeft, ChevronRight, FileSearch, Package, Search, Store } from 'lucide-react';
import { AuthGate } from './AuthGate';
import { CommerceDiscovery } from './CommerceDiscovery';
import { CommerceSignals } from './CommerceSignals';
import { CommerceProductHistory } from './CommerceProductHistory';
import { CommerceStoreSummary } from './CommerceStoreSummary';
import { EmptyPanel, Kpi, PageHeader, StatusBadge } from '@/components/n0ro/brand';
import type { Catalog, Product, Change } from '@/lib/noro-data/commerce/types';

type Row = { id: string; storeId?: string; name?: string; domain?: string; current: Catalog | Product; updatedAt?: string; active?: boolean; platform?: string; monitoringStatus?: string; crawlStatus?: string; crawlFailureReason?: string; firstObservedAt?: string; lastObservedAt?: string; nextCrawlAt?: string; domainEntityId?: string; discoveryEvidence?: { id: string; sourceUrl: string; fetchedAt: string; method: string }[] };
type History = { id: string; observedAt: string; complete: boolean; changes: Change[] };
const base = '/api/v1/noro-data/commerce';

const d = (v?: string | null) => (v ? v.slice(0, 16).replace('T', ' ') : null);
const price = (p: { price: string | null; currency: string | null }) => (p.price !== null && p.currency ? `${p.price} ${p.currency}` : null);

function Source({ url, label = 'Public source' }: { url: string | null; label?: string }) {
  if (!url || !/^https:\/\//i.test(url)) return <span className="text-[12px] text-[var(--fg-4)]">Source URL unavailable</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="n-link inline-flex items-center gap-1 text-[13px]">
      {label} <ArrowUpRight className="h-3 w-3" />
    </a>
  );
}

function Monogram({ name, accent = '#C77DFF' }: { name: string; accent?: string }) {
  return (
    <span className="grid h-8 w-8 flex-none place-items-center rounded-lg border text-[12px] font-semibold uppercase" style={{ borderColor: `${accent}40`, background: `${accent}14`, color: accent }}>
      {name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?'}
    </span>
  );
}

export function StoreIntelligence({ resource, id, commerce = false }: { resource: 'stores' | 'products'; id?: string; commerce?: boolean }) {
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
      <AuthGate product={commerce ? undefined : 'intelligence'}>
        <CatalogView resource={resource} id={id} commerce={commerce} />
      </AuthGate>
    </main>
  );
}

function CatalogView({ resource, id, commerce = false }: { resource: 'stores' | 'products'; id?: string; commerce?: boolean }) {
  const root = commerce ? '/commerce' : '/data';
  const [rows, setRows] = useState<Row[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('title');
  const [url, setUrl] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [evidence, setEvidence] = useState('');
  const [offset, setOffset] = useState(0);
  // Filters reset pagination at the point of change, not in an effect.
  const filter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setOffset(0); };
  // Loading/error derive from which request has settled, so the effect never sets state synchronously.
  const reqKey = JSON.stringify([resource, id, q, category, currency, minPrice, maxPrice, sort, version, offset]);
  const [settled, setSettled] = useState<{ key: string; error: string } | null>(null);
  const loading = settled?.key !== reqKey;
  const busy = loading || actionBusy;
  const error = (settled?.key === reqKey ? settled.error : '') || actionError;
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q, sort, offset: String(offset) });
    if (category) params.set('category', category); if (currency) params.set('currency', currency); if (minPrice) params.set('minPrice', minPrice); if (maxPrice) params.set('maxPrice', maxPrice);
    fetch(`${base}/${resource}${id ? `/${id}` : ''}?${params}`, { signal: controller.signal }).then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); setRows(Array.isArray(body.data) ? body.data : [body.data]); setSettled({ key: reqKey, error: '' }); }).catch(e => { if (!controller.signal.aborted) setSettled({ key: reqKey, error: e.message }); });
    if (resource === 'stores' && id) fetch(`${base}/snapshots/${id}`, { signal: controller.signal }).then(r => r.json()).then(body => setHistory(body.data ?? [])).catch(() => {});
    return () => controller.abort();
  }, [reqKey, resource, id, q, category, currency, minPrice, maxPrice, sort, offset]);
  async function ingest(source: string) {
    setActionBusy(true); setActionError('');
    try { const response = await fetch(`${base}/stores`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: source, refresh: true }) }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setVersion(v => v + 1); }
    catch (e) { setActionError(e instanceof Error ? e.message : 'Could not ingest'); } finally { setActionBusy(false); }
  }
  async function inspectEvidence(evidenceId: string) {
    const response = await fetch(`${base}/evidence/${evidenceId}`); const body = await response.json();
    if (!response.ok) { setActionError(body.error); return; }
    setEvidence(JSON.stringify(body.data, null, 2));
  }

  const item = rows[0];
  const store = resource === 'stores' && id ? (item?.current as Catalog | undefined) : undefined;
  const products = store?.products ?? (resource === 'products' ? rows.map(r => r.current as Product) : []);
  const detailProduct = id && resource === 'products' ? products[0] : undefined;

  const title = store?.name ?? (id && resource === 'stores' ? item?.name : undefined) ?? (detailProduct?.title) ?? (resource === 'stores' ? 'Stores' : 'Product database');
  const description = id
    ? resource === 'stores'
      ? 'Public catalog observations for this store. Every product and change links back to stored source evidence.'
      : 'Last observed facts for this product, with variant detail, price history and raw source evidence.'
    : resource === 'stores'
      ? 'Public Shopify stores under observation. The enabled worker observes each registered catalog on a schedule.'
      : 'Search observed products across monitored stores. Prices are the lowest variant price in the source currency. No sales or performance estimates.';

  const pager = !id && (rows.length > 0 || offset > 0) && (
    <nav aria-label="Results pages" className="flex items-center justify-between gap-4 pt-2">
      <span className="n-mono text-[12px] text-[var(--fg-3)]">Page {offset / 50 + 1} · {rows.length} shown</span>
      <span className="flex gap-2">
        <button disabled={busy || offset === 0} onClick={() => setOffset(n => Math.max(0, n - 50))} className="n-btn n-btn--secondary n-btn--sm"><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
        <button disabled={busy || rows.length < 50 || offset >= 10000} onClick={() => setOffset(n => n + 50)} className="n-btn n-btn--secondary n-btn--sm">Next <ChevronRight className="h-3.5 w-3.5" /></button>
      </span>
    </nav>
  );

  return (
    <div className="space-y-6">
      {id ? (
        <Link href={`${root}/${resource}`} className="inline-flex items-center gap-1.5 text-[13px] text-[var(--fg-3)] hover:text-[var(--fg-1)]">
          <ArrowLeft className="h-3.5 w-3.5" /> {resource === 'stores' ? 'All stores' : 'Product database'}
        </Link>
      ) : null}
      <PageHeader
        product={commerce ? 'commerce' : 'intelligence'}
        eyebrow={commerce ? (resource === 'stores' ? 'Commerce · Store intelligence' : 'Commerce · Product database') : 'Intelligence · Store observations'}
        title={busy && id && !item ? 'Loading…' : title}
        description={description}
        actions={!id && resource === 'products' && commerce ? <Link href="/commerce/signals" className="n-btn n-btn--secondary n-btn--sm">View signals</Link> : null}
      />

      {/* -------- Filters -------- */}
      {!id ? (
        <form onSubmit={e => e.preventDefault()} className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
          <label className="relative min-w-[220px] flex-[2]">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-3)]" />
            <input aria-label="Search" placeholder={`Search ${resource}`} value={q} onChange={e => filter(setQ)(e.target.value)} className="n-input pl-9" />
          </label>
          {resource === 'products' ? (
            <>
              <input aria-label="Category" placeholder="Exact category" value={category} onChange={e => filter(setCategory)(e.target.value)} className="n-input min-w-[150px] flex-1" />
              <input aria-label="Currency" placeholder="Currency (USD)" value={currency} onChange={e => filter(setCurrency)(e.target.value.toUpperCase())} className="n-input n-mono w-[130px] uppercase" />
              <input aria-label="Minimum price" inputMode="decimal" placeholder="Min price" value={minPrice} onChange={e => filter(setMinPrice)(e.target.value)} className="n-input w-[110px]" />
              <input aria-label="Maximum price" inputMode="decimal" placeholder="Max price" value={maxPrice} onChange={e => filter(setMaxPrice)(e.target.value)} className="n-input w-[110px]" />
              <select aria-label="Sort" value={sort} onChange={e => filter(setSort)(e.target.value)} className="n-select w-[160px]">
                <option value="title">Sort: Title</option>
                <option value="price_asc">Price ascending</option>
                <option value="price_desc">Price descending</option>
              </select>
            </>
          ) : null}
        </form>
      ) : null}

      {resource === 'stores' && !id ? (
        <form onSubmit={e => { e.preventDefault(); void ingest(url); }} className="flex flex-wrap gap-2">
          <input aria-label="Public Shopify store URL" type="url" required value={url} placeholder="https://store.example" onChange={e => setUrl(e.target.value)} className="n-input min-w-[260px] flex-1" />
          <button disabled={busy} className="n-btn n-btn--primary">{commerce ? 'Add store' : 'Ingest public store'}</button>
        </form>
      ) : null}

      {error ? <p role="alert" className="n-notice n-notice--error">{error}</p> : null}
      {busy && !rows.length ? (
        <div className="grid gap-2" role="status" aria-label="Loading catalog">
          {[0, 1, 2, 3, 4].map(i => <span key={i} className="n-skel h-12 w-full" />)}
        </div>
      ) : null}
      {id && resource === 'products' && item?.active === false ? <p className="n-notice n-notice--warn">This product was absent from the last complete crawl. These are its last observed facts.</p> : null}
      {!busy && !error && !rows.length ? (
        <EmptyPanel
          icon={resource === 'stores' ? <Store className="h-4 w-4" /> : <Package className="h-4 w-4" />}
          title={resource === 'stores' ? 'No stores observed yet' : 'No products match'}
          body={resource === 'stores' ? 'Stores appear here once registered and observed. Products and changes follow the first crawl.' : 'No observed products match these filters. Missing observations stay missing — nothing is estimated.'}
          action={resource === 'products' && commerce ? <Link href="/commerce/stores" className="n-btn n-btn--secondary n-btn--sm">Go to stores</Link> : undefined}
        />
      ) : null}

      {/* -------- Stores table -------- */}
      {resource === 'stores' && !id && rows.length ? (
        <div className="n-table-wrap">
          <table className="n-table min-w-[820px]">
            <thead><tr><th>Store</th><th>Observed products</th><th>Platform</th><th>Monitoring</th><th>Last observed</th><th>Source</th></tr></thead>
            <tbody>
              {rows.map(row => {
                const cat = row.current as Catalog;
                return (
                  <tr key={row.id}>
                    <td>
                      <Link href={`${root}/stores/${row.id}`} className="flex items-center gap-2.5">
                        <Monogram name={row.name ?? row.domain ?? '?'} />
                        <span className="min-w-0">
                          <span className="n-cell-strong block truncate hover:underline">{row.name}</span>
                          <span className="n-mono block truncate text-[12px] text-[var(--fg-3)]">{row.domain}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="n-mono tabular-nums">{(cat.products?.length ?? 0).toLocaleString('en-US')}</td>
                    <td>{row.platform ?? <span className="text-[var(--fg-4)]">Not observed</span>}</td>
                    <td>{row.monitoringStatus ? <StatusBadge status={row.monitoringStatus === 'ACTIVE' ? 'ACTIVE' : row.monitoringStatus === 'FAILED' ? 'CONFLICTING' : 'NOT_FOUND'} label={row.monitoringStatus.toLowerCase()} /> : <span className="text-[var(--fg-4)]">Unknown</span>}</td>
                    <td className="n-mono text-[12px]">{d(row.lastObservedAt ?? cat.observedAt) ?? '—'}</td>
                    <td><Source url={cat.url ?? `https://${row.domain}`} label="Storefront" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* -------- Store detail -------- */}
      {store ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Observed products" value={store.products.length.toLocaleString('en-US')} hint={store.complete ? 'Complete catalog crawl' : 'Partial crawl · earlier products retained'} />
            <Kpi label="Last observed" value={<span className="n-mono text-[16px]">{d(store.observedAt)?.slice(0, 10) ?? '—'}</span>} hint={d(store.observedAt)?.slice(11) ?? undefined} />
            <Kpi label="Snapshots" value={history.length.toLocaleString('en-US')} hint={`${history.reduce((n, h) => n + h.changes.length, 0)} recorded changes`} />
          </div>
          <div className="n-panel row-span-2 p-5">
            <p className="n-eyebrow">Store facts</p>
            <dl className="mt-4 space-y-2.5 text-[13px]">
              {[
                ['Domain', item?.domain],
                ['Platform', item?.platform ?? 'Not observed'],
                ['Monitoring', item?.monitoringStatus ?? 'Unknown'],
                ['Crawl', item?.crawlStatus ?? 'Unknown'],
                ['First observed', d(item?.firstObservedAt) ?? 'Not observed'],
                ['Next crawl', item?.monitoringStatus === 'ACTIVE' ? d(item?.nextCrawlAt) ?? 'Not scheduled' : 'Not scheduled (capture a snapshot to update)'],
                ['Technologies', store.technology?.map(t => t.name).join(', ') || 'Not observed'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-[var(--fg-4)]">{k}</dt>
                  <dd className="text-right text-[var(--fg-2)]">{v}</dd>
                </div>
              ))}
            </dl>
            {item?.crawlFailureReason ? <p className="n-notice n-notice--warn mt-4 text-[12px]">Last failure: {item.crawlFailureReason}</p> : null}
            <div className="mt-5 grid gap-2 border-t border-[var(--line-1)] pt-4">
              <Source url={store.url ?? `https://${item?.domain}`} label="Open storefront" />
              {store.storeEvidenceId ? <button onClick={() => void inspectEvidence(store.storeEvidenceId!)} className="n-link inline-flex items-center gap-1.5 text-left text-[13px]"><FileSearch className="h-3.5 w-3.5" /> Inspect store source evidence</button> : null}
              {item?.discoveryEvidence?.map(e => <a key={e.id} href={`${base}/discovery-evidence/${e.id}`} target="_blank" rel="noopener noreferrer" className="n-link text-[13px]">Discovery evidence · {e.fetchedAt.slice(0, 10)}</a>)}
              <p className="n-mono break-all text-[12px] text-[var(--fg-4)]">Domain entity: {item?.domainEntityId ?? 'Not linked'}</p>
              <button disabled={busy || !store.url} onClick={() => void ingest(store.url)} className="n-btn n-btn--secondary n-btn--sm mt-1"><Camera className="h-3.5 w-3.5" /> Capture another snapshot</button>
            </div>
          </div>
          <div className="min-w-0 space-y-5">
            {commerce ? <CommerceStoreSummary catalog={store} history={history} /> : null}
            <ProductTable products={products} root={root} linkBy="entity" />
          </div>
        </div>
      ) : null}

      {/* -------- Product list -------- */}
      {resource === 'products' && !id && rows.length ? (
        <ProductTable products={products} rowIds={rows.map(r => r.id)} root={root} linkBy="row" />
      ) : null}

      {/* -------- Product detail -------- */}
      {detailProduct ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            <div className="n-card n-card--raised p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="n-mono text-[12px] uppercase tracking-[0.1em] text-[var(--fg-3)]">Lowest variant price at last observation</p>
                  <p className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">{price(detailProduct) ?? <span className="text-[20px] text-[var(--fg-3)]">Price unavailable — currency not confirmed</span>}</p>
                </div>
                {commerce ? (
                  <span className={`n-status ${detailProduct.available === undefined ? 'n-status--missing' : detailProduct.available ? 'n-status--official' : 'n-status--reported'}`}>
                    {detailProduct.available === undefined ? 'Availability not observed' : detailProduct.available ? 'Available at observation' : 'Unavailable at observation'}
                  </span>
                ) : null}
              </div>
              <p className="mt-4 text-[13px] text-[var(--fg-3)]">{detailProduct.category || 'Category not supplied'} · {detailProduct.vendor || 'Vendor not supplied'}</p>
              {detailProduct.description ? <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--fg-2)]">{detailProduct.description}</p> : null}
            </div>
            {commerce && id ? <CommerceProductHistory id={id} /> : null}
            {commerce ? (
              <div className="n-panel">
                <div className="n-panel__head"><p className="n-panel__title">Variants</p><span className="n-chip n-chip--mono !h-5">{detailProduct.variants?.length ?? 0}</span></div>
                {detailProduct.variants?.length ? (
                  <div className="overflow-x-auto">
                    <table className="n-table">
                      <thead><tr><th>Variant</th><th>Price</th><th>Compare-at</th><th>Availability</th></tr></thead>
                      <tbody>
                        {detailProduct.variants.map(v => (
                          <tr key={v.id}>
                            <td className="n-cell-strong">{v.title}</td>
                            <td className="n-mono">{price(v) ?? 'Price unavailable'}</td>
                            <td className="n-mono">{v.compareAtPrice ?? 'Not supplied'}</td>
                            <td>{v.available === undefined ? 'Not observed' : v.available ? 'Available' : 'Unavailable'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="n-small p-5">Variants not observed.</p>}
              </div>
            ) : null}
          </div>
          <aside className="space-y-4">
            <div className="n-panel p-5">
              <p className="n-eyebrow">Evidence</p>
              <div className="mt-4 grid gap-2.5">
                <Source url={detailProduct.url} label="Open product page" />
                <button onClick={() => void inspectEvidence(detailProduct.evidenceId)} className="n-link inline-flex items-center gap-1.5 text-left text-[13px]"><FileSearch className="h-3.5 w-3.5" /> Inspect raw source evidence</button>
                {detailProduct.pageEvidenceId ? <button onClick={() => void inspectEvidence(detailProduct.pageEvidenceId!)} className="n-link inline-flex items-center gap-1.5 text-left text-[13px]"><FileSearch className="h-3.5 w-3.5" /> Inspect landing-page evidence</button> : null}
              </div>
              {commerce ? (
                <dl className="mt-5 space-y-2 border-t border-[var(--line-1)] pt-4 text-[13px]">
                  <div className="flex justify-between gap-3"><dt className="text-[var(--fg-4)]">First observed</dt><dd className="n-mono">{d(item?.firstObservedAt) ?? 'Not recorded'}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[var(--fg-4)]">Last observed</dt><dd className="n-mono">{d(item?.lastObservedAt) ?? 'Not recorded'}</dd></div>
                </dl>
              ) : null}
            </div>
            <div className="n-panel p-5">
              <p className="n-eyebrow">Collections</p>
              {detailProduct.collections.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">{detailProduct.collections.map(c => <span key={c.id} className="n-chip">{c.title}</span>)}</div>
              ) : <p className="n-small mt-3">None observed.</p>}
            </div>
            {item?.storeId ? <Link href={`${root}/stores/${item.storeId}`} className="n-btn n-btn--secondary w-full">View store and history</Link> : null}
          </aside>
        </div>
      ) : null}

      {pager}

      {/* -------- Observation history -------- */}
      {history.length ? (
        <section className="n-panel">
          <div className="n-panel__head"><p className="n-panel__title">Observation history</p><span className="n-chip n-chip--mono !h-5">{history.length} snapshots</span></div>
          <ol className="n-timeline p-5" style={{ ['--accent' as string]: '#C77DFF' }}>
            {history.map(h => (
              <li key={h.id} className="n-timeline__item">
                <span className="n-timeline__dot" />
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="n-mono text-[12px] text-[var(--fg-2)]">{d(h.observedAt)}</span>
                    <span className={`n-status ${h.complete ? 'n-status--official' : 'n-status--reported'}`}>{h.complete ? 'Complete' : 'Partial'}</span>
                    <span className="text-[13px] text-[var(--fg-3)]">{h.changes.length} change{h.changes.length === 1 ? '' : 's'}</span>
                  </summary>
                  <ul className="mt-3 space-y-2">
                    {h.changes.map((c, i) => (
                      <li key={i} className="rounded-lg border border-[var(--line-1)] bg-[var(--ink-1)] p-3 text-[13px]">
                        <span className="font-medium capitalize">{c.kind.replaceAll('_', ' ')}</span> <span className="n-mono text-[12px] text-[var(--fg-4)]">{c.productId ?? ''}</span>
                        <pre className="n-mono mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[12px] text-[var(--fg-3)]">{JSON.stringify({ before: c.before, after: c.after }, null, 2)}</pre>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {commerce && resource === 'stores' && id ? <CommerceSignals storeId={id} embedded /> : null}

      {evidence ? (
        <details open className="n-panel p-4">
          <summary className="cursor-pointer text-[13px] font-semibold">Raw evidence</summary>
          <pre className="n-code mt-3 max-h-96 overflow-auto !whitespace-pre-wrap break-all">{evidence}</pre>
        </details>
      ) : null}
      {commerce && resource === 'stores' && !id ? <div id="register" className="scroll-mt-24"><CommerceDiscovery /></div> : null}
    </div>
  );
}

function ProductTable({ products, rowIds, root, linkBy }: { products: Product[]; rowIds?: string[]; root: string; linkBy: 'row' | 'entity' }) {
  if (!products.length) return <EmptyPanel icon={<Package className="h-4 w-4" />} title="No products observed" body="This store has no observed products in the stored catalog." />;
  return (
    <div className="n-table-wrap">
      <table className="n-table min-w-[760px]">
        <thead><tr><th>Product</th><th>Price</th><th>Category</th><th>Collections</th><th>Source</th></tr></thead>
        <tbody>
          {products.map((p, index) => {
            const href = linkBy === 'row' ? `${root}/products/${rowIds?.[index]}` : p.entityId ? `${root}/products/${p.entityId}` : null;
            return (
              <tr key={p.id}>
                <td>
                  <span className="flex items-center gap-2.5">
                    <Monogram name={p.title} />
                    <span className="min-w-0">
                      {href ? <Link href={href} className="n-cell-strong block max-w-[320px] truncate hover:underline">{p.title}</Link> : <span className="n-cell-strong block max-w-[320px] truncate">{p.title}</span>}
                      <span className="block truncate text-[12px] text-[var(--fg-3)]">{p.vendor || 'Vendor not supplied'}</span>
                    </span>
                  </span>
                </td>
                <td className="n-mono whitespace-nowrap">{price(p) ?? <span className="text-[var(--fg-4)]">Unavailable</span>}</td>
                <td>{p.category || <span className="text-[var(--fg-4)]">Not supplied</span>}</td>
                <td className="max-w-[220px] truncate text-[13px]">{p.collections.map(c => c.title).join(', ') || <span className="text-[var(--fg-4)]">None observed</span>}</td>
                <td><Source url={p.url} label="Page" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
