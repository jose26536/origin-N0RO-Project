import test from 'node:test';
import assert from 'node:assert/strict';
import { ShopifyProvider } from './shopify';
import { detectChanges } from './changes';
import { projection, CommerceRepository } from './repository';
import { commerceHttp, type CommerceDependencies } from './http';
import type { Catalog, Product } from './types';
const product = (id = 'p1', price = '10.00'): Product => ({ id, title: 'Public shoe', handle: 'shoe', description: 'Description', category: 'Shoes', vendor: 'Shop', url: 'https://shop.example/products/shoe', price, currency: 'USD', collections: [{ id: 'c1', title: 'Shoes', handle: 'shoes' }], evidenceId: 'e1' });
const catalog = (products = [product()], complete = true): Catalog => ({ domain: 'shop.example', name: 'Shop', url: 'https://shop.example', provider: 'shopify-storefront-public', observedAt: '2026-10-04T12:00:00.000Z', complete, products, evidence: [], pageHash: 'first' });
const payload = (products = [product()], next = false, cursor: string | null = null) => ({ data: { shop: { name: 'Shop', primaryDomain: { url: 'https://shop.example' } }, products: { nodes: products.map(p => ({ ...p, productType: p.category, onlineStoreUrl: p.url, priceRange: { minVariantPrice: { amount: p.price, currencyCode: p.currency } }, collections: { nodes: p.collections, pageInfo: { hasNextPage: false } } })), pageInfo: { hasNextPage: next, endCursor: cursor } } } });
function fixture(responses: unknown[], maxPages = 50) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => { calls.push({ url: String(url), init }); if (init?.method !== 'POST') return new Response('<script>Shopify.shop = "test.myshopify.com";</script><h1>Shop</h1>'); const value = responses.shift(); return value instanceof Response ? value : Response.json(value); }) as typeof fetch;
  return { calls, provider: new ShopifyProvider(fetcher, async () => {}, async () => {}, maxPages, 0, { assert: async () => {}, evidence: () => [] }) };
}
test('public discovery normalizes prices, collections, URLs and separate verifiable raw evidence', async () => {
  const { provider, calls } = fixture([payload()]); const result = await provider.crawl('https://shop.example');
  assert.equal(result.products[0].price, '10.00'); assert.equal(result.products[0].collections[0].title, 'Shoes'); assert.equal(result.complete, true);
  assert.equal(result.products[0].evidenceId, result.evidence[1].id); assert.equal(result.evidence[1].sha256.length, 64); assert.deepEqual(JSON.parse(result.evidence[1].body), payload());
  assert.equal(calls[1].url, 'https://test.myshopify.com/api/2026-10/graphql.json'); assert.ok(!JSON.parse(String(calls[1].init?.body)).query.includes('mutation'));
});
test('full pagination accumulates products and passes source cursor', async () => {
  const { provider, calls } = fixture([payload([product()], true, 'next'), payload([product('p2')])]); const result = await provider.crawl('https://shop.example');
  assert.equal(result.products.length, 2); assert.equal(JSON.parse(String(calls[2].init?.body)).variables.cursor, 'next'); assert.equal(result.complete, true);
});
test('bounded pagination is explicitly partial', async () => { const { provider } = fixture([payload([product()], true, 'next')], 1); assert.equal((await provider.crawl('https://shop.example')).complete, false); });
test('cached observations retain original timestamps and explicit refresh fetches again', async () => { const { provider, calls } = fixture([payload(), payload()]); const first = await provider.crawl('https://shop.example'); assert.deepEqual(await provider.crawl('https://shop.example'), first); assert.equal(calls.length, 2); await provider.crawl('https://shop.example', true); assert.equal(calls.length, 4); });
test('429 response retries a bounded read-only query', async () => { const { provider, calls } = fixture([new Response('', { status: 429 }), payload()]); assert.equal((await provider.crawl('https://shop.example')).products.length, 1); assert.equal(calls.length, 3); });
test('provider GraphQL errors cannot fabricate an empty complete catalog', async () => { const { provider } = fixture([{ errors: [{ message: 'Unavailable' }] }]); await assert.rejects(provider.crawl('https://shop.example')); });
test('invalid price and malformed provider payload fail closed', async () => { const { provider } = fixture([payload([product('p1', '-1')])]); await assert.rejects(provider.crawl('https://shop.example')); });
test('duplicate product pagination fails rather than overwriting observations', async () => { const { provider } = fixture([payload([product()], true, 'x'), payload()]); await assert.rejects(provider.crawl('https://shop.example')); });
test('collection coverage cannot silently truncate', async () => { const data = payload(); data.data.products.nodes[0].collections.pageInfo.hasNextPage = true; const { provider } = fixture([data]); await assert.rejects(provider.crawl('https://shop.example')); });
test('private destinations are rejected before a network request', async () => { let called = false; const provider = new ShopifyProvider((async () => { called = true; return new Response(''); }) as typeof fetch); await assert.rejects(provider.crawl('http://127.0.0.1')); assert.equal(called, false); });
test('redirect destinations are validated individually', async () => { const urls: string[] = []; const provider = new ShopifyProvider((async () => new Response('', { status: 302, headers: { location: 'https://private.example/' } })) as typeof fetch, async url => { urls.push(url); if (url.includes('private')) throw new Error('Private'); }, async () => {}); await assert.rejects(provider.crawl('https://public.example')); assert.ok(urls.some(url => url.includes('private'))); });
test('new product is source-backed, removal only follows complete coverage', () => { const old = catalog(); assert.equal(detectChanges(old, catalog([product(), product('p2')]))[0].kind, 'new_product'); assert.equal(detectChanges(old, catalog([]))[0].kind, 'removed_product'); assert.equal(detectChanges(old, catalog([], false)).length, 0); });
test('price, product and page changes retain before/after values', () => { const next = catalog([product('p1', '12.00')]); next.products[0].description = 'Changed'; next.pageHash = 'second'; assert.deepEqual(detectChanges(catalog(), next).map(c => c.kind), ['price_change', 'product_change', 'page_change']); });
test('unchanged recrawl has no changes despite new evidence IDs', () => { const next = catalog(); next.products[0].evidenceId = 'e2'; assert.equal(detectChanges(catalog(), next).length, 0); });
test('partial projections retain unseen products; complete empty catalogs remove them', () => { assert.equal(projection(catalog(), catalog([], false)).products.length, 1); assert.equal(projection(catalog(), catalog([])).products.length, 0); assert.equal(projection(catalog(), catalog()).evidence.length, 0); });
const dependencies = (overrides: Partial<CommerceDependencies> = {}): CommerceDependencies => ({ authenticate: async () => 'account-one', rateLimit: async () => false, provider: { crawl: async () => catalog() }, repository: { ingest: async () => ({ storeId: 'one' }), query: async () => [] }, ...overrides });
test('API rejects anonymous callers before any provider or repository access', async () => { const response = await commerceHttp(new Request('https://n0ro.com/api'), ['stores'], dependencies({ authenticate: async () => null, repository: { ingest: async () => { throw new Error('should not run'); }, query: async () => { throw new Error('should not run'); } } })); assert.equal(response.status, 401); });
test('API scopes queries to authenticated account ignoring caller accountId', async () => { let scope = ''; const response = await commerceHttp(new Request('https://n0ro.com/api?accountId=other'), ['products'], dependencies({ repository: { ingest: async () => ({}), query: async account => { scope = account; return []; } } })); assert.equal(response.status, 200); assert.equal(scope, 'account-one'); });
test('API cookie writes require same-origin; explicit user ingestion is the only write path', async () => { const request = (origin?: string) => new Request('https://n0ro.com/api', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify({ url: 'https://shop.example' }) }); assert.equal((await commerceHttp(request(), ['stores'], dependencies())).status, 403); assert.equal((await commerceHttp(request('https://n0ro.com'), ['stores'], dependencies())).status, 201); });
test('API rate limits ingestion before provider access and masks storage diagnostics', async () => { assert.equal((await commerceHttp(new Request('https://n0ro.com/api'), ['stores'], dependencies({ rateLimit: async () => true }))).status, 429); const response = await commerceHttp(new Request('https://n0ro.com/api'), ['stores'], dependencies({ repository: { ingest: async () => ({}), query: async () => { throw new Error('postgresql://secret'); } } })); assert.equal(response.status, 503); assert.ok(!(await response.text()).includes('postgresql')); });
test('repository search validates currency, bounds and ordering before executing', async () => { const calls: unknown[] = []; const db = { noroDataCommerceProduct: { findMany: async (args: unknown) => { calls.push(args); return []; } } }; const repo = new CommerceRepository(db as never); await assert.rejects(repo.query('one', 'products', undefined, new URLSearchParams('minPrice=10'))); await assert.rejects(repo.query('one', 'products', undefined, new URLSearchParams('currency=USD&minPrice=20&maxPrice=10'))); await repo.query('one', 'products', undefined, new URLSearchParams('q=shoe&currency=USD&minPrice=10&category=Shoes&sort=price_asc')); const query = calls[0] as { where: { accountId: string; price: { gte: string } }; take: number }; assert.equal(query.where.accountId, 'one'); assert.equal(query.where.price.gte, '10'); assert.equal(query.take, 50); });
test('repository detail and history queries enforce account isolation', async () => { const calls: { where: { accountId: string } }[] = []; const db = { noroDataCommerceStore: { findFirst: async (q: typeof calls[number]) => { calls.push(q); return null; } }, noroDataCommerceEvidence: { findFirst: async (q: typeof calls[number]) => { calls.push(q); return null; } }, noroDataCommerceSnapshot: { findMany: async (q: typeof calls[number]) => { calls.push(q); return []; } } }; const repo = new CommerceRepository(db as never); await repo.query('one', 'stores', 'foreign-id', new URLSearchParams()); await repo.query('one', 'evidence', 'foreign-id', new URLSearchParams()); await repo.query('one', 'snapshots', 'foreign-id', new URLSearchParams()); assert.ok(calls.every(c => c.where.accountId === 'one')); });
test('equivalent decimal representations do not fabricate price changes', () => { assert.equal(detectChanges(catalog([product('p1','10.00')]), catalog([product('p1','10.0')])).length, 0); });
test('public product HTML is independently sourced and page changes are detected', async () => {
  let text = 'Original page';
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => init?.method === 'POST' ? Response.json(payload()) : new Response(String(url).includes('/products/') ? `<h1>${text}</h1>` : '<script>Shopify.shop = "test.myshopify.com";</script><h1>Shop</h1>')) as typeof fetch;
  const provider = new ShopifyProvider(fetcher, async () => {}, async () => {}, 50, 5, { assert: async () => {}, evidence: () => [] });
  const first = await provider.crawl('https://shop.example'); text = 'Updated page'; const second = await provider.crawl('https://shop.example', true);
  assert.ok(first.products[0].pageEvidenceId); assert.equal(first.evidence.find(e => e.id === first.products[0].pageEvidenceId)?.url, first.products[0].url);
  assert.equal(detectChanges(first, second)[0].kind, 'page_change'); assert.equal(detectChanges(first, second)[0].productId, 'p1');
});
test('a missed page fetch retains the previous independently dated page evidence', () => { const before = catalog(); before.products[0].pageHash = 'prior'; before.products[0].pageEvidenceId = 'prior-evidence'; const next = projection(before, catalog()); assert.equal(next.products[0].pageEvidenceId, 'prior-evidence'); assert.equal(detectChanges(before, catalog()).length, 0); });
test('malformed and oversized API bodies are rejected before provider access', async () => {
  let calls = 0; const deps = dependencies({ provider: { crawl: async () => { calls++; return catalog(); } } });
  const request = (body: string) => new Request('https://n0ro.com/api', { method: 'POST', headers: { origin: 'https://n0ro.com' }, body });
  assert.equal((await commerceHttp(request('{bad'), ['stores'], deps)).status, 400);
  assert.equal((await commerceHttp(request('null'), ['stores'], deps)).status, 400);
  assert.equal((await commerceHttp(request('x'.repeat(5000)), ['stores'], deps)).status, 413); assert.equal(calls, 0);
});
test('nested collection pagination preserves each collection source evidence', async () => {
  const first = payload(); first.data.products.nodes[0].collections.pageInfo = { hasNextPage: true, endCursor: 'c-next' } as typeof first.data.products.nodes[0]['collections']['pageInfo'];
  const { provider } = fixture([first, { data: { product: { collections: { nodes: [{ id: 'c2', title: 'Sale', handle: 'sale' }], pageInfo: { hasNextPage: false, endCursor: null } } } } }]);
  const result = await provider.crawl('https://shop.example'); assert.equal(result.products[0].collections.length, 2); assert.equal(result.products[0].collections[1].evidenceId, result.evidence[2].id);
});
test('new store/product workspace routes remain inside NORO Intelligence', async () => { const { productFromWorkspacePath } = await import('../architecture'); assert.equal(productFromWorkspacePath('/data/stores'), 'intelligence'); assert.equal(productFromWorkspacePath('/data/products/product-id'), 'intelligence'); });
test('source-backed variant pagination retains price, compare-at, availability and distinct evidence', async () => {
  const first = payload();
  Object.assign(first.data.products.nodes[0], { availableForSale: true, variants: { nodes: [{ id: 'v1', title: 'Small', price: { amount: '10', currencyCode: 'USD' }, compareAtPrice: { amount: '12', currencyCode: 'USD' }, availableForSale: true }], pageInfo: { hasNextPage: true, endCursor: 'variant-next' } } });
  const { provider } = fixture([first, { data: { product: { variants: { nodes: [{ id: 'v2', title: 'Large', price: { amount: '11', currencyCode: 'USD' }, compareAtPrice: null, availableForSale: false }], pageInfo: { hasNextPage: false, endCursor: null } } } } }]);
  const result = await provider.crawl('https://shop.example'); const p = result.products[0];
  assert.equal(p.variants?.length,2); assert.equal(p.variantsComplete,true); assert.equal(p.available,true);
  assert.equal(p.variants![0].compareAtPrice,'12'); assert.equal(p.variants![1].available,false); assert.equal(p.variants![1].evidenceId,result.evidence[2].id);
});
