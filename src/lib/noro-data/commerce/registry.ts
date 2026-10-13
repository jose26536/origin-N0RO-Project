import { Prisma, type PrismaClient } from '@prisma/client';
import { commerceId, normalizeStoreDomain } from './identity';
import { linkStoreDomain } from './entity-linkage';
import type { Evidence } from './types';
export type DiscoveryRow = { domain: string; discovery_source: string; discovered_at: string };
export type Detection = { platform: 'shopify'; provider: string; evidence: Evidence[]; method: string };
export async function findRegisteredStore(tx: Prisma.TransactionClient, accountId: string, input: string) {
  const domain = normalizeStoreDomain(input);
  const store=await tx.noroDataCommerceStore.findFirst({ where: { accountId, OR: [{ canonicalDomain: domain }, { domain: { in: [domain, `www.${domain}`] } }] } });
  if(store)return store;
  const alias=await tx.noroDataCommerceStoreAlias.findFirst({where:{accountId,domain}});
  return alias?tx.noroDataCommerceStore.findFirst({where:{id:alias.storeId,accountId}}):null;
}
export class StoreRegistry {
  constructor(private db: PrismaClient) {}
  async register(accountId: string, row: DiscoveryRow, detection: Detection) {
    const domain = normalizeStoreDomain(row.domain);
    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${commerceId(accountId, domain)}))`;
      const old = await findRegisteredStore(tx, accountId, domain);
      if (!detection.evidence.length) throw new Error('Shopify detection requires evidence');
      if (old) {
        if (old.monitoringStatus === 'ACTIVE') return { store: old, created: false, activated: false };
        // Operator imports can enroll an existing catalog without changing its ID/history.
        const domainEntityId = old.domainEntityId ?? await linkStoreDomain(tx, accountId, domain, old.sourceUrl);
        const store = await tx.noroDataCommerceStore.update({ where: { id: old.id }, data: { canonicalDomain: domain, domainEntityId, monitoringStatus: 'ACTIVE', crawlStatus: 'IDLE', crawlFailureReason: null, provider: detection.provider, discoverySource: row.discovery_source, nextCrawlAt: new Date() } });
        await tx.noroDataCommerceDiscoveryEvidence.createMany({ data: detection.evidence.map(e => ({ id: commerceId(accountId, old.id, e.id), accountId, storeId: old.id, sourceUrl: e.url, fetchedAt: new Date(e.fetchedAt), contentHash: e.sha256, contentType: e.contentType, body: e.body, method: detection.method })) });
        return { store, created: false, activated: true };
      }
      const id = commerceId(accountId, domain);
      const domainEntityId = await linkStoreDomain(tx, accountId, domain, `https://${domain}`);
      const store = await tx.noroDataCommerceStore.create({ data: { id, accountId, domain, canonicalDomain: domain, domainEntityId, name: domain, sourceUrl: `https://${domain}`, current: {}, updatedAt: new Date(), discoveredAt: new Date(row.discovered_at), discoverySource: row.discovery_source, platform: detection.platform, provider: detection.provider } });
      await tx.noroDataCommerceDiscoveryEvidence.createMany({ data: detection.evidence.map(e => ({ id: commerceId(accountId, id, e.id), accountId, storeId: id, sourceUrl: e.url, fetchedAt: new Date(e.fetchedAt), contentHash: e.sha256, contentType: e.contentType, body: e.body, method: detection.method })) });
      return { store, created: true, activated: false };
    });
  }
}
