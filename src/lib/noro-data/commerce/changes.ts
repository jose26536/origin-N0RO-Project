import { completeness, type Catalog, type Change } from './types';
export function detectChanges(previous: Catalog | undefined, next: Catalog): Change[] {
  const decimal = (value: string) => value.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  const changes: Change[] = [];
  const old = new Map(previous?.products.map(p => [p.id, p]) ?? []);
  const current = new Set(next.products.map(p => p.id));
  for (const product of next.products) {
    const before = old.get(product.id);
    if (!before) changes.push({ kind: 'new_product', productId: product.id, before: null, after: product });
    else {
      if (before.price !== null && product.price !== null && product.currency !== null && before.currency === product.currency && /^[A-Z]{3}$/.test(product.currency) && decimal(before.price) !== decimal(product.price)) changes.push({ kind: 'price_change', productId: product.id, before: { price: before.price, currency: before.currency }, after: { price: product.price, currency: product.currency } });
      const comparable = (p: typeof product) => JSON.stringify([p.title, p.description, p.category, p.vendor, p.url, p.collections.map(c => [c.id, c.title, c.handle]).sort((a,b) => a[0].localeCompare(b[0]))]);
      if (comparable(before) !== comparable(product)) changes.push({ kind: 'product_change', productId: product.id, before, after: product });
      if (before.pageHash && product.pageHash && before.pageHash !== product.pageHash) changes.push({ kind: 'page_change', productId: product.id, before: before.pageHash, after: product.pageHash });
    }
  }
  if (completeness(next) === 'COMPLETE' && (!previous || completeness(previous) === 'COMPLETE')) for (const product of old.values()) if (!current.has(product.id)) changes.push({ kind: 'removed_product', productId: product.id, before: product, after: null });
  if (previous && previous.pageHash !== next.pageHash) changes.push({ kind: 'page_change', before: previous.pageHash, after: next.pageHash });
  return changes;
}
