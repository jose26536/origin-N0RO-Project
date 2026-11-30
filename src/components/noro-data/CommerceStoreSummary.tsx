'use client';
import { summarizeCatalog, type SnapshotHistoryEntry } from '@/lib/noro-data/commerce/store-summary';
import type { Catalog } from '@/lib/noro-data/commerce/types';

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

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs uppercase tracking-widest text-[#aaa6b8]">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p>{note && <p className="mt-1 text-xs text-[#aaa6b8]">{note}</p>}</div>;
}

export function CommerceStoreSummary({ catalog, history }: { catalog: Catalog; history: SnapshotHistoryEntry[] }) {
  const s = summarizeCatalog(catalog, history);
  const main = s.prices[0];
  const pct = (n: number) => (s.productCount ? `${Math.round((n / s.productCount) * 100)}%` : '—');
  return <section aria-label="Store summary" data-testid="commerce-store-summary" className="space-y-4 rounded-2xl border border-[#a890ff]/30 p-5">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-xl font-semibold">Store summary</h2>
      <p className="text-xs text-[#aaa6b8]">Counted from the latest observed public catalog. No sales, traffic or revenue estimates.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label="Products observed" value={String(s.productCount)} note={`${s.variantCount} variants`} />
      <Stat label="In stock" value={pct(s.available)} note={`${s.available} available · ${s.unavailable} unavailable${s.availabilityUnknown ? ` · ${s.availabilityUnknown} not observed` : ''}`} />
      <Stat label="Price range" value={main ? `${money(main.min, main.currency)} – ${money(main.max, main.currency)}` : 'Not observed'} note={main ? `Median ${money(main.median, main.currency)} · ${main.pricedProducts} priced products` : undefined} />
      <Stat label="On sale" value={String(s.sale.productsOnSale)} note={s.sale.productsOnSale ? `Median ${s.sale.medianDiscountPct}% off · up to ${s.sale.maxDiscountPct}% off` : 'No compare-at discounts observed'} />
    </div>
    {s.prices.length > 1 && <p className="text-sm text-[#aaa6b8]">Other currencies: {s.prices.slice(1).map((p) => `${p.currency} ${money(p.min, p.currency)} – ${money(p.max, p.currency)} (${p.pricedProducts})`).join(' · ')}</p>}
    {s.unpricedProducts > 0 && <p className="text-sm text-[#aaa6b8]">{s.unpricedProducts} products have no comparable price (missing price or currency not confirmed).</p>}
    <div className="grid gap-4 md:grid-cols-3 text-sm">
      <div><h3 className="mb-2 font-medium">Top categories</h3>{s.topCategories.length ? <ul className="space-y-1">{s.topCategories.map((c) => <li key={c.name} className="flex justify-between gap-3"><span className="truncate">{c.name}</span><span className="text-[#aaa6b8]">{c.count}</span></li>)}</ul> : <p className="text-[#aaa6b8]">No categories supplied</p>}</div>
      <div><h3 className="mb-2 font-medium">Top vendors</h3>{s.topVendors.length ? <ul className="space-y-1">{s.topVendors.map((c) => <li key={c.name} className="flex justify-between gap-3"><span className="truncate">{c.name}</span><span className="text-[#aaa6b8]">{c.count}</span></li>)}</ul> : <p className="text-[#aaa6b8]">No vendors supplied</p>}</div>
      <div><h3 className="mb-2 font-medium">Since the previous snapshot</h3>{s.latestChanges
        ? <ul className="space-y-1"><li>{s.latestChanges.priceChanges} price changes</li><li>{s.latestChanges.newProducts} new products</li><li>{s.latestChanges.removedProducts} removed products</li><li>{s.latestChanges.otherChanges} other product or page changes</li><li className="text-xs text-[#aaa6b8]">Observed {formatObservedAt(s.latestChanges.observedAt)} · {s.snapshotCount} snapshots</li></ul>
        : <p className="text-[#aaa6b8]">First snapshot is the baseline. Changes appear after the next snapshot.</p>}</div>
    </div>
  </section>;
}
