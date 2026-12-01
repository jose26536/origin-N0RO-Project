import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { observeStore } from './observe';
import type { Catalog, CommerceProvider } from './types';

const url = process.env.NORO_COMMERCE_TEST_DATABASE_URL;
// An explicit loopback-only test URL is mandatory. Never use DATABASE_URL here.
if (url && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Commerce observe tests require an isolated loopback database');

function provider(domain: string, prices: string[]): CommerceProvider & { calls: number } {
  const p = {
    calls: 0,
    async crawl(): Promise<Catalog> {
      const price = prices[Math.min(p.calls, prices.length - 1)]!;
      const at = new Date(Date.UTC(2026, 11, 1, 12, 0, p.calls)).toISOString();
      const evidenceId = `${domain}-e${p.calls}`;
      p.calls += 1;
      return {
        domain, name: 'Observe Shop', url: `https://${domain}`, provider: 'fixture', observedAt: at, complete: true, pageHash: 'home',
        products: [{ id: 'source-p1', title: 'Mug', handle: 'mug', description: 'fixture', category: 'Mugs', vendor: 'Shop', url: `https://${domain}/products/mug`, price, currency: 'USD', collections: [], evidenceId }],
        evidence: [{ id: evidenceId, url: `https://${domain}/products.json`, fetchedAt: at, sha256: 'hash', body: JSON.stringify({ price }), contentType: 'application/json' }],
      };
    },
  };
  return p;
}

test('a brand-new store can be added, then re-observed under the crawl lease', { skip: !url }, async () => {
  const db = new PrismaClient({ datasources: { db: { url: url! } } });
  const account = `observe-${randomUUID()}`;
  const domain = `${account}.example`;
  const shop = provider(domain, ['10.00', '8.00']);
  try {
    // First add: no store row exists yet, so no lease row can reference it.
    const first = await observeStore(db, shop, account, `https://${domain}`, true);
    assert.ok(first.storeId);
    const store = await db.noroDataCommerceStore.findFirst({ where: { id: first.storeId, accountId: account } });
    assert.ok(store, 'store saved');

    // Second observation: the store exists, so the crawl lease is taken and released.
    const second = await observeStore(db, shop, account, `https://${domain}`, true);
    assert.equal(second.storeId, first.storeId);
    assert.ok(second.changes.some((c) => c.kind === 'price_change'), 'price change recorded');
    assert.equal(await db.noroDataCommerceCrawlLease.count({ where: { accountId: account } }), 0, 'lease released');
  } finally {
    await db.$disconnect();
  }
});
