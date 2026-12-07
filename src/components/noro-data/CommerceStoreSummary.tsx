'use client';
import { summarizeCatalog, type SnapshotHistoryEntry } from '@/lib/noro-data/commerce/store-summary';
import type { Catalog } from '@/lib/noro-data/commerce/types';
import { Kpi } from '@/components/n0ro/brand';

export function formatObservedAt(value: string | null | undefined): string {
  if (!value) return 'Not observed';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date) + ' UTC';
}

function money(value: number, currency: string): string {
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value); }
  catch { return `${value.toFixed(2)} ${currency}`; }
}

export function CommerceStoreSummary({ catalog, history }: { catalog: Catalog; history: SnapshotHistoryEntry[] }) {
  const s = summarizeCatalog(catalog, history);
  const main = s.prices[0];
  const pct = (n: number) => (s.productCount ? `${Math.round((n / s.productCount) * 100)}%` : '—');
  const muted = 'text-[var(--fg-3)]';
  const list = (items: { name: string; count: number }[], empty: string) => items.length
    ? <ul className="space-y-1.5">{items.map((c) => <li key={c.name} className="flex justify-between gap-3"><span className="truncate text-[var(--fg-2)]">{c.name}</span><span className="n-mono tabular-nums text-[var(--fg-3)]">{c.count}</span></li>)}</ul>
    : <p className={muted}>{empty}</p>;
  return <section aria-label="Store summary" data-testid="commerce-store-summary" className="n-panel overflow-hidden">
    <div className="n-panel__head flex-wrap gap-2"><p className="n-panel__title">Store summary</p><span className="text-[12px] text-[var(--fg-3)]">Counted from the latest observed public catalog. No sales, traffic or revenue estimates.</span></div>
    <div className="space-y-5 p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Products observed" value={s.productCount.toLocaleString('en-US')} hint={`${s.variantCount} variants`} />
        <Kpi label="In stock" value={pct(s.available)} hint={`${s.available} available · ${s.unavailable} unavailable${s.availabilityUnknown ? ` · ${s.availabilityUnknown} not observed` : ''}`} />
        <Kpi label="Price range" value={main ? <span className="text-[18px]">{money(main.min, main.currency)} – {money(main.max, main.currency)}</span> : 'Not observed'} hint={main ? `Median ${money(main.median, main.currency)} · ${main.pricedProducts} priced products` : undefined} />
        <Kpi label="On sale" value={String(s.sale.productsOnSale)} hint={s.sale.productsOnSale ? `Median ${s.sale.medianDiscountPct}% off · up to ${s.sale.maxDiscountPct}% off` : 'No compare-at discounts observed'} />
      </div>
      {s.prices.length > 1 ? <p className={`text-[13px] ${muted}`}>Other currencies: {s.prices.slice(1).map((p) => `${p.currency} ${money(p.min, p.currency)} – ${money(p.max, p.currency)} (${p.pricedProducts})`).join(' · ')}</p> : null}
      {s.unpricedProducts > 0 ? <p className={`text-[13px] ${muted}`}>{s.unpricedProducts} products have no comparable price (missing price or currency not confirmed).</p> : null}
      <div className="grid gap-5 text-[13px] md:grid-cols-3">
        <div><p className="n-eyebrow mb-3">Top categories</p>{list(s.topCategories, 'No categories supplied')}</div>
        <div><p className="n-eyebrow mb-3">Top vendors</p>{list(s.topVendors, 'No vendors supplied')}</div>
        <div><p className="n-eyebrow mb-3">Since the previous snapshot</p>{s.latestChanges
          ? <ul className="space-y-1.5 text-[var(--fg-2)]"><li>{s.latestChanges.priceChanges} price changes</li><li>{s.latestChanges.newProducts} new products</li><li>{s.latestChanges.removedProducts} removed products</li><li>{s.latestChanges.otherChanges} other product or page changes</li><li className="n-mono text-[12px] text-[var(--fg-4)]">Observed {formatObservedAt(s.latestChanges.observedAt)} · {s.snapshotCount} snapshots</li></ul>
          : <p className={muted}>First snapshot is the baseline. Changes appear after the next snapshot.</p>}</div>
      </div>
    </div>
  </section>;
}
