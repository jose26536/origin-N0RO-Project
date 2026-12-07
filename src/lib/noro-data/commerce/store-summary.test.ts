import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { summarizeCatalog } from './store-summary';
import type { Product, Variant } from './types';

function variant(price: string | null, compareAtPrice: string | null = null, extra: Partial<Variant> = {}): Variant {
  return { id: `v-${Math.random()}`, title: 'Default', price, currency: 'USD', compareAtPrice, evidenceId: 'e', ...extra };
}

function product(id: string, extra: Partial<Product> = {}): Product {
  return {
    id, title: id, handle: id, description: '', category: 'Coffee', vendor: 'Acme', url: null,
    price: '10.00', currency: 'USD', currencyStatus: 'CURRENCY_CONFIRMED', collections: [], evidenceId: 'e',
    variants: [variant('10.00')], available: true, ...extra,
  };
}

describe('store summary (observed facts only)', () => {
  it('counts products, variants and availability without guessing unknowns', () => {
    const s = summarizeCatalog({ products: [
      product('a'),
      product('b', { available: false, variants: [variant('5'), variant('6')] }),
      product('c', { available: undefined }),
    ] });
    assert.equal(s.productCount, 3);
    assert.equal(s.variantCount, 4);
    assert.equal(s.available, 1);
    assert.equal(s.unavailable, 1);
    assert.equal(s.availabilityUnknown, 1);
  });

  it('computes min, median and max per currency and never mixes currencies', () => {
    const s = summarizeCatalog({ products: [
      product('a', { price: '10' }), product('b', { price: '30' }), product('c', { price: '20' }), product('d', { price: '40' }),
      product('e', { price: '99', currency: 'EUR' }),
    ] });
    assert.deepEqual(s.prices, [
      { currency: 'USD', pricedProducts: 4, min: 10, median: 25, max: 40 },
      { currency: 'EUR', pricedProducts: 1, min: 99, median: 99, max: 99 },
    ]);
  });

  it('leaves out prices that are missing or have no confirmed currency', () => {
    const s = summarizeCatalog({ products: [
      product('a', { price: null }),
      product('b', { currency: null }),
      product('c', { currencyStatus: 'CURRENCY_CONFLICT' }),
      product('d', { price: 'not-a-number' }),
      product('e'),
    ] });
    assert.equal(s.unpricedProducts, 4);
    assert.equal(s.prices[0]!.pricedProducts, 1);
  });

  it('counts a product as on sale only when compare-at is above price', () => {
    const s = summarizeCatalog({ products: [
      product('half', { variants: [variant('50', '100')] }),
      product('quarter', { variants: [variant('75', '100'), variant('90', '100')] }),
      product('equal', { variants: [variant('100', '100')] }),
      product('lower-compare', { variants: [variant('100', '80')] }),
      product('no-compare'),
      product('other-currency', { variants: [variant('10', '100', { currency: 'EUR' })] }),
    ] });
    assert.equal(s.sale.productsOnSale, 2);
    assert.equal(s.sale.maxDiscountPct, 50);
    assert.equal(s.sale.medianDiscountPct, 37.5);
  });

  it('reports no sale numbers when nothing is discounted', () => {
    const s = summarizeCatalog({ products: [product('a')] });
    assert.deepEqual(s.sale, { productsOnSale: 0, medianDiscountPct: null, maxDiscountPct: null });
  });

  it('ranks top categories and vendors and skips blanks', () => {
    const s = summarizeCatalog({ products: [
      product('a', { category: 'Pods' }), product('b', { category: 'Pods' }), product('c', { category: 'Beans' }),
      product('d', { category: '' }), product('e', { category: '  ', vendor: 'Other' }),
    ] });
    assert.deepEqual(s.topCategories, [{ name: 'Pods', count: 2 }, { name: 'Beans', count: 1 }]);
    assert.deepEqual(s.topVendors, [{ name: 'Acme', count: 4 }, { name: 'Other', count: 1 }]);
  });

  it('treats the first snapshot as a baseline, not as changes', () => {
    const baseline = { observedAt: '2026-11-01T00:00:00Z', changes: [{ kind: 'new_product' as const, before: null, after: {} }] };
    assert.equal(summarizeCatalog({ products: [] }, [baseline]).latestChanges, null);
  });

  it('summarises the most recent snapshot after the baseline, whatever order history arrives in', () => {
    const history = [
      { observedAt: '2026-11-03T00:00:00Z', changes: [
        { kind: 'price_change' as const, before: '10', after: '8' },
        { kind: 'price_change' as const, before: '20', after: '18' },
        { kind: 'removed_product' as const, before: {}, after: null },
        { kind: 'page_change' as const, before: 'a', after: 'b' },
      ] },
      { observedAt: '2026-11-01T00:00:00Z', changes: [{ kind: 'new_product' as const, before: null, after: {} }] },
      { observedAt: '2026-11-02T00:00:00Z', changes: [{ kind: 'new_product' as const, before: null, after: {} }] },
    ];
    const s = summarizeCatalog({ products: [] }, history);
    assert.equal(s.snapshotCount, 3);
    assert.deepEqual(s.latestChanges, { observedAt: '2026-11-03T00:00:00Z', newProducts: 0, removedProducts: 1, priceChanges: 2, otherChanges: 1 });
  });

  it('handles an empty catalog', () => {
    const s = summarizeCatalog({ products: [] });
    assert.equal(s.productCount, 0);
    assert.deepEqual(s.prices, []);
    assert.deepEqual(s.topCategories, []);
  });
});
