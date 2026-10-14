// Explicit local-only acceptance proof. This never reads DATABASE_URL or application credentials.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { ShopifyProvider } from '../src/lib/noro-data/commerce/shopify';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
async function main() {
  const database = process.env.NORO_COMMERCE_TEST_DATABASE_URL;
  if (!database || !['127.0.0.1', 'localhost'].includes(new URL(database).hostname)) throw new Error('Explicit isolated loopback database required');
  const source = process.argv[2]; if (!source) throw new Error('Public store URL required');
  const db = new PrismaClient({ datasources: { db: { url: database } } });
  const provider = new ShopifyProvider(); const repo = new CommerceRepository(db);
  try {
    const firstCatalog = await provider.crawl(source, true);
    const first = await repo.ingest('local-public-store-proof', firstCatalog);
    const secondCatalog = await provider.crawl(source, true);
    const second = await repo.ingest('local-public-store-proof', secondCatalog);
    const products = await repo.query('local-public-store-proof', 'products', undefined, new URLSearchParams()) as { id: string; current: unknown }[];
    assert.ok(products.length > 0); assert.ok(secondCatalog.evidence.length > 0);
    const detail = await repo.query('local-public-store-proof', 'products', products[0].id, new URLSearchParams()); assert.ok(detail);
    const snapshots = await repo.query('local-public-store-proof', 'snapshots', first.storeId, new URLSearchParams()) as unknown[]; assert.ok(snapshots.length >= 2);
    console.log(JSON.stringify({ source, store: firstCatalog.name, domain: firstCatalog.domain, observedProducts: firstCatalog.products.length, complete: firstCatalog.complete, rawEvidenceCount: firstCatalog.evidence.length, snapshots: snapshots.length, secondCrawlChanges: second.changes.map(c => ({ kind: c.kind, productId: c.productId })), exampleProduct: firstCatalog.products[0], localOnly: true }, null, 2));
  } finally { await db.$disconnect(); }
}
main().catch(error => { console.error('Local public-store proof failed; no production data accessed'); console.error(error instanceof Error ? error.name : 'Unknown error'); if (error?.code) console.error(`Error code: ${error.code}`); if (error instanceof Error && !/prisma|database|postgres/i.test(error.message)) console.error(error.message.replace(/https?:\/\/\S+/g, '[public URL]')); process.exitCode = 1; });
