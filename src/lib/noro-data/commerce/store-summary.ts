import type { Catalog, Change, Product } from './types';

/**
 * Descriptive summary of one observed catalog. Every number is counted from
 * observed public catalog facts; nothing here estimates sales, traffic or revenue.
 */
export type PriceStats = { currency: string; pricedProducts: number; min: number; median: number; max: number };
export type SaleStats = { productsOnSale: number; medianDiscountPct: number | null; maxDiscountPct: number | null };
export type CountRow = { name: string; count: number };
export type ChangeCounts = { observedAt: string; newProducts: number; removedProducts: number; priceChanges: number; otherChanges: number };
export type StoreSummary = {
  productCount: number;
  variantCount: number;
  available: number;
  unavailable: number;
  availabilityUnknown: number;
  unpricedProducts: number;
  prices: PriceStats[];
  sale: SaleStats;
  topCategories: CountRow[];
  topVendors: CountRow[];
  snapshotCount: number;
  latestChanges: ChangeCounts | null;
};
export type SnapshotHistoryEntry = { observedAt: string; changes: Change[] };

function amount(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

function topCounts(values: string[], limit: number): CountRow[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const name = raw.trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Largest observed discount on a product: compare-at above price, same currency. */
function productDiscountPct(product: Product): number | null {
  let best: number | null = null;
  for (const v of product.variants ?? []) {
    const price = amount(v.price);
    const compareAt = amount(v.compareAtPrice);
    if (price === null || compareAt === null || compareAt <= price || compareAt === 0) continue;
    if (v.currency && product.currency && v.currency !== product.currency) continue;
    const pct = ((compareAt - price) / compareAt) * 100;
    if (best === null || pct > best) best = pct;
  }
  return best;
}

function countChanges(entry: SnapshotHistoryEntry): ChangeCounts {
  const out: ChangeCounts = { observedAt: entry.observedAt, newProducts: 0, removedProducts: 0, priceChanges: 0, otherChanges: 0 };
  for (const c of entry.changes) {
    if (c.kind === 'new_product') out.newProducts += 1;
    else if (c.kind === 'removed_product') out.removedProducts += 1;
    else if (c.kind === 'price_change') out.priceChanges += 1;
    else out.otherChanges += 1;
  }
  return out;
}

export function summarizeCatalog(catalog: Pick<Catalog, 'products'>, history: SnapshotHistoryEntry[] = []): StoreSummary {
  const products = catalog.products ?? [];
  let variantCount = 0;
  let available = 0;
  let unavailable = 0;
  let availabilityUnknown = 0;
  let unpricedProducts = 0;
  const byCurrency = new Map<string, number[]>();
  const discounts: number[] = [];

  for (const p of products) {
    variantCount += p.variants?.length ?? 0;
    if (p.available === true) available += 1;
    else if (p.available === false) unavailable += 1;
    else availabilityUnknown += 1;

    const price = amount(p.price);
    // A price without a confirmed currency is not comparable, so it is not counted as priced.
    if (price === null || !p.currency || p.currencyStatus === 'CURRENCY_CONFLICT' || p.currencyStatus === 'CURRENCY_UNAVAILABLE') {
      unpricedProducts += 1;
    } else {
      const list = byCurrency.get(p.currency) ?? [];
      list.push(price);
      byCurrency.set(p.currency, list);
    }

    const pct = productDiscountPct(p);
    if (pct !== null) discounts.push(pct);
  }

  const prices: PriceStats[] = [...byCurrency.entries()]
    .map(([currency, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      return { currency, pricedProducts: sorted.length, min: round2(sorted[0]!), median: round2(median(sorted)), max: round2(sorted[sorted.length - 1]!) };
    })
    .sort((a, b) => b.pricedProducts - a.pricedProducts || a.currency.localeCompare(b.currency));

  const sortedDiscounts = [...discounts].sort((a, b) => a - b);
  const sale: SaleStats = {
    productsOnSale: sortedDiscounts.length,
    medianDiscountPct: sortedDiscounts.length ? round1(median(sortedDiscounts)) : null,
    maxDiscountPct: sortedDiscounts.length ? round1(sortedDiscounts[sortedDiscounts.length - 1]!) : null,
  };

  // The oldest snapshot is the baseline: its "changes" only list what was first seen.
  const chronological = [...history].sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  const latest = chronological.length > 1 ? chronological[chronological.length - 1]! : null;

  return {
    productCount: products.length,
    variantCount,
    available,
    unavailable,
    availabilityUnknown,
    unpricedProducts,
    prices,
    sale,
    topCategories: topCounts(products.map((p) => p.category ?? ''), 5),
    topVendors: topCounts(products.map((p) => p.vendor ?? ''), 5),
    snapshotCount: history.length,
    latestChanges: latest ? countChanges(latest) : null,
  };
}
