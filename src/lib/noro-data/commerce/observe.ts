import type { PrismaClient } from '@prisma/client';
import { CommerceRepository } from './repository';
import { normalizeStoreDomain } from './identity';
import { findRegisteredStore } from './registry';
import { withStoreCrawlLock } from './scheduler';
import type { CommerceProvider } from './types';

/**
 * Crawl a public store for an account and save the observation.
 *
 * The crawl lease row must reference an existing store (production enforces
 * commerce_lease_tenant_store_fk), so a store that is not saved yet cannot be leased.
 * A first observation therefore skips the lease; the repository's own transaction
 * lock still serialises its save. Stores that already exist keep the lease, so two
 * crawls of the same store never run at once.
 */
export async function observeStore(db: PrismaClient, provider: CommerceProvider, accountId: string, url: string, refresh: boolean) {
  const domain = normalizeStoreDomain(url);
  const existing = await findRegisteredStore(db, accountId, domain);
  const crawlAndSave = async () => {
    const catalog = await provider.crawl(url, refresh);
    if (normalizeStoreDomain(catalog.domain) !== domain && catalog.identity?.requestedDomain !== domain) throw new Error('Invalid store identity');
    return new CommerceRepository(db).ingest(accountId, catalog);
  };
  return existing ? withStoreCrawlLock(db, accountId, existing.id, crawlAndSave) : crawlAndSave();
}
