import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoveryProjection, readShopifyDiscovery, publicationProfile, type DiscoveryStore } from './lead-discovery';
import { discoveryHttp } from './lead-discovery-http';
import type { PrismaClient } from '@prisma/client';
import type { Signal } from './intelligence/types';
const store = (id: string): DiscoveryStore => ({ id, name: id, domain: `${id}.example`, canonicalDomain: null, platform: 'shopify', sourceUrl: `https://${id}.example`, lastObservedAt: new Date('2026-10-01'), updatedAt: new Date('2026-10-01') });
const signal = (id: string, confidence: 'LOW' | 'HIGH'): Signal => ({ storeId: id, signalId: id, status: 'ACTIVE', validFrom: '2026-01-01', validUntil: null, confidence, severity: 'LOW', signalType: 'PRICING_ACTIVITY', explanationFacts: ['Observed price changed'], evidenceIds: ['e'] } as Signal);
test('unknown score remains unknown; signal ordering preserves existing confidence', () => { const r = discoveryProjection([store('a'), store('b')], [], [signal('a', 'LOW'), signal('b', 'HIGH')], new URLSearchParams()); assert.equal(r.items[0].id, 'b'); assert.equal(r.items[0].score, null); assert.equal(r.items[0].identityStatus, 'UNRESOLVED'); });
test('website corroboration never becomes registry verification', () => { const r = discoveryProjection([store('a')], [{ storeId: 'a', observedAt: new Date(), payload: { status: 'RESOLVED', registryVerified: false, companyId: 'company', legalName: 'Operator' } }], [], new URLSearchParams()); assert.equal(r.items[0].identityStatus, 'WEBSITE_CORROBORATED'); });
test('expired and superseded signals never qualify a storefront filter', () => { const r = discoveryProjection([store('a')], [], [{ ...signal('a', 'HIGH'), status: 'SUPERSEDED' }, { ...signal('a', 'HIGH'), validUntil: '2026-01-01' }], new URLSearchParams('signalType=PRICING_ACTIVITY')); assert.equal(r.total, 0); });
test('search, pagination and deterministic tie ordering', () => { const r = discoveryProjection([store('b'), store('a')], [], [], new URLSearchParams('q=example&limit=1&offset=1')); assert.equal(r.total, 2); assert.equal(r.items[0].id, 'b'); });
test('untrusted source schemes excluded and invalid pagination rejected', () => { const r = discoveryProjection([{ ...store('a'), sourceUrl: 'javascript:alert(1)' }], [], [], new URLSearchParams()); assert.deepEqual(r.items[0].sourceUrls, []); assert.throws(() => discoveryProjection([], [], [], new URLSearchParams('limit=999')), /Invalid/); });
test('anonymous and nonentitled requests cannot query corpus or create Checkout', async () => {
  let reads = 0;
  const deps = { authenticate: async () => null as string | null, entitled: async () => false, limited: async () => false, query: async () => { reads++; return {}; } };
  assert.equal((await discoveryHttp(new Request('https://n0ro.com/api'), deps)).status, 401);
  deps.authenticate = async () => 'account:a';
  const blocked = await discoveryHttp(new Request('https://n0ro.com/api'), deps);
  assert.equal(blocked.status, 402); assert.equal(reads, 0); assert.match((await blocked.json()).activation, /product=leads/);
});
test('entitlement-authorized query receives only authenticated account; errors sanitized', async () => {
  const deps = { authenticate: async () => 'account:a', entitled: async (id: string) => id === 'account:a', limited: async () => false, query: async (id: string) => { assert.equal(id, 'account:a'); throw Error('postgresql://SECRET'); } };
  const response = await discoveryHttp(new Request('https://n0ro.com/api'), deps);
  assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /SECRET/);
  deps.query = async () => { throw Error('Invalid discovery query'); };
  assert.equal((await discoveryHttp(new Request('https://n0ro.com/api'), deps)).status, 400);
});
test('repository scopes every corpus query to authenticated tenant without benchmark fallback', async () => {
  let reads = 0;
  const findMany = async (query: { where: { accountId: string } }) => { assert.equal(query.where.accountId, 'account:a'); reads++; return []; };
  const db = { $queryRaw: async (q: { values: unknown[]; sql: string }) => { assert.ok(q.values.includes('account:a')); assert.match(q.sql, /publicationState/); return []; }, noroDataCommerceStore: { findMany }, noroDataCommerceAssessment: { findMany }, noroDataCommerceSignal: { findMany } } as unknown as PrismaClient;
  const result = await readShopifyDiscovery(db, 'account:a', new URLSearchParams());
  assert.equal(result.total, 0); assert.equal(reads, 3);
});
test('broken company evidence cannot become a corroborated profile', async () => {
  const db = {
    $queryRaw: async () => [{ id: 'a' }],
    noroDataCommerceStore: { findMany: async () => [store('a')] },
    noroDataCommerceAssessment: { findMany: async () => [{ storeId: 'a', observedAt: new Date(), payload: { status: 'RESOLVED', companyId: 'company', legalName: 'Unproven' }, evidenceIds: ['missing'] }] },
    noroDataCommerceSignal: { findMany: async () => [] },
    noroDataCommerceDiscoveryEvidence: { findMany: async (q: { where: { accountId: string; storeId: string } }) => { assert.equal(q.where.accountId, 'account:a'); assert.equal(q.where.storeId, 'a'); return []; } },
  } as unknown as PrismaClient;
  const result = await readShopifyDiscovery(db, 'account:a', new URLSearchParams());
  assert.equal(result.items[0].identityStatus, 'UNRESOLVED'); assert.equal(result.items[0].companyId, null); assert.equal(result.items[0].companyName, null);
});
test('publication lookup is parameterized and does not fetch catalog JSON', async () => {
  const account = "account:quote'", id = "store' OR true --";
  const db = {
    $queryRaw: async (q: { values: unknown[]; sql: string }) => { assert.ok(q.values.includes(account)); assert.ok(q.values.includes(id)); assert.ok(!q.sql.includes(id)); assert.match(q.sql, /SELECT "id"/); assert.match(q.sql, /publicationState' = 'VERIFIED'/); assert.match(q.sql, /LIMIT 10001/); return [{ id: 'published' }]; },
    noroDataCommerceStore: { findMany: async (q: {where: {accountId:string;id:{in:string[]}}}) => { assert.equal(q.where.accountId,account);assert.deepEqual(q.where.id.in,['published']);return []; } },
    noroDataCommerceAssessment: { findMany: async()=>[] },noroDataCommerceSignal: { findMany: async()=>[] },
  } as unknown as PrismaClient;
  assert.equal((await readShopifyDiscovery(db,account,new URLSearchParams({storeId:id}))).total,0);
});

test('identity, signal coverage and confidence filters preserve factual distinctions', () => {
 const identities = [{ storeId: 'a', observedAt: new Date(), payload: { status: 'RESOLVED', registryVerified: false, legalName: 'Operator' } }];
 const rows = [store('a'), store('b')], signals = [signal('a', 'HIGH')];
 assert.equal(discoveryProjection(rows, identities, signals, new URLSearchParams('identity=WEBSITE_CORROBORATED&hasSignals=true&confidence=HIGH')).items[0].id, 'a');
 assert.equal(discoveryProjection(rows, identities, signals, new URLSearchParams('identity=REGISTRY_VERIFIED')).total, 0);
 assert.equal(discoveryProjection(rows, identities, signals, new URLSearchParams('hasSignals=false')).items[0].id, 'b');
 assert.throws(() => discoveryProjection(rows, [], [], new URLSearchParams('identity=LEGALLY_VERIFIED')), /Invalid/);
});
test('activity ordering counts existing active signals without introducing scores', () => {
 const result = discoveryProjection([store('a'), store('b')], [], [signal('b', 'LOW'), { ...signal('b', 'HIGH'), signalId: 'other' }], new URLSearchParams('sort=activity'));
 assert.equal(result.items[0].id, 'b'); assert.equal(result.items[0].score, null);
});
test('profile reports stored catalog facts and timestamped sources without inventing missing data', () => {
 const profile = publicationProfile({ verification: { verification_status: 'ACTIVE_VERIFIED_SHOPIFY', verification_timestamp: '2026-10-01T00:00:00Z', final_url: 'https://store.example/' }, catalogReference: { productCount: 493, originalCompleteness: 'PARTIAL', provider: 'shopify-public' } }, [{ id: 'e', sourceUrl: 'https://store.example/products.json', observedAt: '2026-10-01T00:00:00Z', contentHash: 'abc', kind: 'SIGNAL_SOURCE' }]);
 assert.equal(profile.catalog.productCount, 493); assert.equal(profile.catalog.completeness, 'PARTIAL'); assert.equal(profile.evidence.length, 1);
 assert.equal(publicationProfile({}, []).catalog.productCount, null);
 assert.equal(publicationProfile({ verification: { final_url: 'javascript:alert(1)' } }, []).verification.finalUrl, null);
});
