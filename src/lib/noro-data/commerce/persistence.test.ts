import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { CommerceRepository } from './repository';
import type { Catalog } from './types';
const url = process.env.NORO_COMMERCE_TEST_DATABASE_URL;
// An explicit loopback-only test URL is mandatory. Never use DATABASE_URL here.
if (url && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Commerce persistence tests require an isolated loopback database');
test('atomic persistence, restart, search, tenant boundaries, partial coverage and immutable evidence', { skip: !url }, async () => {
  let db = new PrismaClient({ datasources: { db: { url: url! } } });
  const account = `test-${randomUUID()}`;
  const otherAccount = `${account}-other`;
  const make = (price = '10.00', complete = true, empty = false, time = 0): Catalog => ({ domain: `${account}.example`, name: 'Persistence Shop', url: 'https://shop.example', provider: 'fixture', observedAt: new Date(Date.UTC(2026,9,4,12,0,time)).toISOString(), complete, pageHash: 'home', products: empty ? [] : [{ id: 'source-p1', title: 'Public Shoe', handle: 'shoe', description: 'Test-only fixture', category: 'Shoes', vendor: 'Shop', url: 'https://shop.example/products/shoe', price, currency: 'USD', collections: [], evidenceId: `${account}-e${time}` }], evidence: [{ id: `${account}-e${time}`, url: 'https://shop.example/api', fetchedAt: new Date(Date.UTC(2026,9,4,12,0,time)).toISOString(), sha256: 'hash', body: JSON.stringify({ price }), contentType: 'application/json' }] });
  let repo = new CommerceRepository(db);
  try {
    const first = await repo.ingest(account, make());
    const other = await repo.ingest(otherAccount, make());
    assert.notEqual(first.storeId, other.storeId);
    assert.equal(first.changes[0].kind, 'new_product');
    await db.$disconnect(); db = new PrismaClient({ datasources: { db: { url: url! } } }); repo = new CommerceRepository(db);
    const products = await repo.query(account, 'products', undefined, new URLSearchParams('q=Shoe&currency=USD&minPrice=9&maxPrice=11&category=Shoes')) as { id: string }[];
    assert.equal(products.length, 1);
    const storeDetail = await repo.query(account, 'stores', first.storeId, new URLSearchParams()) as { current: Catalog };
    assert.equal(storeDetail.current.products[0].entityId, products[0].id);
    const firstEvidenceId = storeDetail.current.products[0].evidenceId;
    assert.equal(await repo.query('foreign', 'products', products[0].id, new URLSearchParams()), null);
    const second = await repo.ingest(account, make('12.00', true, false, 1));
    assert.equal(second.changes[0].kind, 'price_change');
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams('currency=USD&maxPrice=11')) as unknown[]).length, 0);
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams('q=does-not-match')) as unknown[]).length, 0);
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams('currency=EUR')) as unknown[]).length, 0);
    assert.equal((await repo.ingest(account, make())).cached, true);
    assert.equal((await repo.ingest(account, make('12.00', false, true, 2))).changes.length, 0);
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams()) as unknown[]).length, 1);
    const removed = await repo.ingest(account, make('12.00', true, true, 3)); assert.equal(removed.changes[0].kind, 'removed_product');
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams()) as unknown[]).length, 0);
    assert.equal(await repo.query(otherAccount, 'evidence', firstEvidenceId, new URLSearchParams()), null);
    const raw = await repo.query(account, 'evidence', firstEvidenceId, new URLSearchParams()) as { body: string }; assert.equal(JSON.parse(raw.body).price, '10.00');
    assert.equal((await repo.query(account, 'snapshots', first.storeId, new URLSearchParams()) as unknown[]).length, 4);
    // A failed evidence insert rolls back the snapshot and normalized projection together.
    const broken = make('99.00', true, false, 4); broken.evidence[0].id = `${account}-e0`;
    await assert.rejects(repo.ingest(account, broken));
    assert.equal((await repo.query(account, 'products', undefined, new URLSearchParams()) as unknown[]).length, 0);
    assert.equal((await repo.query(account, 'snapshots', first.storeId, new URLSearchParams()) as unknown[]).length, 4);
  } finally {
    // Preserve append-only history, even for fixtures. The isolated database is disposable.
    // Keep the prior Phase 1 cleanup only when no historical observations were committed.
    if (!(await db.noroDataCommerceObservation.count({ where: { accountId: { in: [account, otherAccount] } } }))) {
      await db.noroDataCommerceEvidence.deleteMany({ where: { accountId: { in: [account, otherAccount] } } });
      await db.noroDataCommerceSnapshot.deleteMany({ where: { accountId: { in: [account, otherAccount] } } });
      await db.noroDataCommerceProduct.deleteMany({ where: { accountId: { in: [account, otherAccount] } } });
      await db.noroDataCommerceStore.deleteMany({ where: { accountId: { in: [account, otherAccount] } } });
    }
    await db.$disconnect();
  }
});
