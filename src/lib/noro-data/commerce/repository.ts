import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { detectChanges } from './changes';
import { completeness, type Catalog } from './types';
import { normalizeStoreDomain } from './identity';
import { findRegisteredStore } from './registry';
import { linkStoreDomain } from './entity-linkage';
import { appendObservations } from './observations';
import { stageCatalog } from './ingest-batches';
import { fenceCrawl } from './crawl-lease';
import { appendStagedObservations } from './staged-observations';
import { insertStagedSnapshot,updateStagedProjection } from './catalog-promotion';
import { assertWritableCommerceHistory } from './publication-scope';
const stableId = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export function projection(previous: Catalog | undefined, next: Catalog): Catalog {
  const retained = completeness(next) === 'COMPLETE' ? [] : previous?.products.filter(p => !next.products.some(n => n.id === p.id)) ?? [];
  const products = next.products.map(p => {
    const prior = previous?.products.find(old => old.id === p.id);
    return !p.pageHash && prior?.pageHash ? { ...p, pageHash: prior.pageHash, pageEvidenceId: prior.pageEvidenceId } : p;
  });
  return { ...next, evidence: [], products: [...products, ...retained] };
}
const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value));
export class CommerceRepository {
  constructor(private db: PrismaClient) {}
  async ingest(accountId: string, catalog: Catalog) {
    // A public provider cache can be reused across tenants; evidence IDs must not collide or leak ownership.
    const evidenceId = (id: string) => stableId(accountId, 'evidence', id);
    catalog = {
      ...catalog,
      currencyResolution:catalog.currencyResolution?{...catalog.currencyResolution,evidenceIds:catalog.currencyResolution.evidenceIds.map(evidenceId)}:undefined,
      identity: catalog.identity ? { ...catalog.identity, evidenceIds: catalog.identity.evidenceIds.map(evidenceId), redirectChain: catalog.identity.redirectChain.map(r => ({ ...r, evidenceId: evidenceId(r.evidenceId) })) } : undefined,
      homeEvidenceId: catalog.homeEvidenceId ? evidenceId(catalog.homeEvidenceId) : undefined,
      storeEvidenceId: catalog.storeEvidenceId ? evidenceId(catalog.storeEvidenceId) : undefined,
      evidence: catalog.evidence.map(e => ({ ...e, id: evidenceId(e.id) })),
      accessEvidenceIds: catalog.accessEvidenceIds?.map(evidenceId),
      detections: catalog.detections?.map(d => ({ ...d, evidence: { ...d.evidence, evidenceId: evidenceId(d.evidence.evidenceId) } })),
      coverage: catalog.coverage ? { ...catalog.coverage, evidenceIds: catalog.coverage.evidenceIds.map(evidenceId) } : undefined,
      providerAttempts: catalog.providerAttempts?.map(a => ({ ...a, evidenceIds: a.evidenceIds.map(evidenceId) })),
      technology: catalog.technology?.map(t => ({ ...t, evidenceId: evidenceId(t.evidenceId) })),
      products: catalog.products.map(p => ({ ...p, variants: p.variants?.map(v => ({ ...v, evidenceId: evidenceId(v.evidenceId) })), evidenceId: evidenceId(p.evidenceId), pageEvidenceId: p.pageEvidenceId ? evidenceId(p.pageEvidenceId) : undefined, collections: p.collections.map(c => ({ ...c, evidenceId: c.evidenceId ? evidenceId(c.evidenceId) : undefined })) })),
    };
    const canonical = normalizeStoreDomain(catalog.domain);
    const lockId = stableId(accountId, canonical);
    const registered = await findRegisteredStore(this.db, accountId, canonical) ?? (catalog.identity ? await findRegisteredStore(this.db, accountId, catalog.identity.requestedDomain) : null);
    if (registered) assertWritableCommerceHistory(registered.current);
    if (registered && Math.max(registered.lastObservedAt?.getTime() ?? 0, Date.parse((registered.current as unknown as Catalog).observedAt ?? '') || 0) >= Date.parse(catalog.observedAt)) return { storeId: registered.id, cached: true, changes: [] };
    const staged = await stageCatalog(this.db, accountId, registered?.id ?? lockId, catalog);
    const published = await this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registered?.id ?? lockId}))`;
      const old = registered ? await tx.noroDataCommerceStore.findFirst({where:{id:registered.id,accountId}}) : await findRegisteredStore(tx, accountId, canonical);
      if (old) assertWritableCommerceHistory(old.current);
      const storeId = old?.id ?? lockId;
      await fenceCrawl(tx, accountId, storeId);
      if (old && Math.max(old.lastObservedAt?.getTime() ?? 0, Date.parse((old.current as unknown as Catalog).observedAt ?? '') || 0) >= Date.parse(catalog.observedAt)) return { storeId, cached: true, changes: [] };
      const before = old?.current && (old.current as unknown as Catalog).products ? old.current as unknown as Catalog : undefined;
      const domainEntityId = old?.domainEntityId ?? await linkStoreDomain(tx, accountId, canonical, catalog.url);
      const changes = detectChanges(before, catalog).filter(c => c.kind !== 'removed_product');
      if (completeness(catalog) === 'COMPLETE') {
        const comparable = await tx.noroDataCommerceSnapshot.findFirst({ where: { accountId, storeId, complete: true, completeness:'COMPLETE', catalog: { path: ['provider'], equals: catalog.provider } }, orderBy: { observedAt: 'desc' } });
        if (comparable) changes.push(...detectChanges(comparable.catalog as unknown as Catalog, catalog).filter(c => c.kind === 'removed_product'));
      }
      const earliest = before && !old?.firstObservedAt ? await tx.noroDataCommerceSnapshot.findFirst({ where: { accountId, storeId }, orderBy: { observedAt: 'asc' } }) : null;
      const firstObservedAt = old?.firstObservedAt ?? earliest?.observedAt ?? new Date(catalog.observedAt);
      // Different public providers can expose different catalogs. Only proven same-provider removals retire facts.
      const removedIds = new Set(changes.filter(c => c.kind === 'removed_product').map(c => c.productId!));
      await tx.noroDataCommerceStore.upsert({ where: { id: storeId }, create: { id: storeId, accountId, monitoringStatus: 'PAUSED', discoverySource: 'legacy-explicit-observation', domain: catalog.domain, name: catalog.name, sourceUrl: catalog.url, current: {}, canonicalDomain: canonical, domainEntityId, firstObservedAt: firstObservedAt, lastObservedAt: new Date(catalog.observedAt), lastSuccessfulCrawlAt: new Date(catalog.observedAt), nextCrawlAt: new Date(Date.parse(catalog.observedAt) + (old?.crawlInterval ?? 86400) * 1000), crawlStatus: 'IDLE', crawlFailureReason: null, updatedAt: new Date(catalog.observedAt) }, update: { name: catalog.name, sourceUrl: catalog.url,  canonicalDomain: canonical, domainEntityId, firstObservedAt: firstObservedAt, lastObservedAt: new Date(catalog.observedAt), lastSuccessfulCrawlAt: new Date(catalog.observedAt), nextCrawlAt: new Date(Date.parse(catalog.observedAt) + (old?.crawlInterval ?? 86400) * 1000), crawlStatus: 'IDLE', crawlFailureReason: null, updatedAt: new Date(catalog.observedAt) } });
      const snapshotId = staged.ingestId;
      await insertStagedSnapshot(tx, accountId, storeId, snapshotId, catalog, changes);
      await tx.$executeRaw`INSERT INTO "NoroDataCommerceEvidence" ("id","accountId","storeId","snapshotId","sourceUrl","fetchedAt","contentHash","contentType","body") SELECT p."evidenceId",${accountId},${storeId},${snapshotId},p."metadata"->>'url',(p."metadata"->>'fetchedAt')::timestamp,p."metadata"->>'sha256',p."metadata"->>'contentType',string_agg(p."body",'' ORDER BY p."ordinal") FROM "NoroDataCommerceEvidencePart" p WHERE p."accountId"=${accountId} AND p."ingestId"=${snapshotId} GROUP BY p."evidenceId",p."metadata"`;
      if(catalog.identity)for(const domain of new Set([catalog.identity.requestedDomain,catalog.identity.finalDomain,catalog.identity.canonicalDomain])){
        const id=stableId(accountId,'store-alias',domain);
        await tx.noroDataCommerceStoreAlias.createMany({data:[{id,accountId,storeId,domain,evidenceIds:catalog.identity.evidenceIds}],skipDuplicates:true});
        const alias=await tx.noroDataCommerceStoreAlias.findFirstOrThrow({where:{accountId,domain}});if(alias.storeId!==storeId)throw new Error('Conflicting store identity alias');
      }
      // Backfill the last real legacy snapshot once; never manufacture historical observations.
      if (before && !(await tx.noroDataCommerceObservation.count({ where: { accountId, storeId } }))) {
        const legacy = await tx.noroDataCommerceSnapshot.findFirst({ where: { accountId, storeId, id: { not: snapshotId } }, orderBy: { observedAt: 'desc' } });
        if (legacy) await appendObservations(tx, accountId, storeId, legacy.id, legacy.catalog as unknown as Catalog);
      }
      const written = await appendStagedObservations(tx, accountId, storeId, snapshotId, catalog);
      // Promote the already durable batches with one server-side set operation, not N network round trips.
      await tx.$executeRaw`INSERT INTO "NoroDataCommerceProduct" ("id","accountId","storeId","sourceId","title","category","currency","price","active","current") SELECT r."id",r."accountId",r."storeId",r."sourceId",r."title",r."category",r."currency",r."price"::numeric,true,r."current" FROM "NoroDataCommerceIngestBatch" b CROSS JOIN LATERAL jsonb_to_recordset(b."payload") AS r("id" text,"accountId" text,"storeId" text,"sourceId" text,"title" text,"category" text,"currency" text,"price" text,"current" jsonb) WHERE b."accountId"=${accountId} AND b."ingestId"=${staged.ingestId} ON CONFLICT ("id") DO UPDATE SET "title"=EXCLUDED."title","category"=EXCLUDED."category","currency"=EXCLUDED."currency","price"=EXCLUDED."price","active"=true,"current"=EXCLUDED."current" WHERE "NoroDataCommerceProduct"."accountId"=EXCLUDED."accountId" AND "NoroDataCommerceProduct"."storeId"=EXCLUDED."storeId"`;
      if (removedIds.size) await tx.noroDataCommerceProduct.updateMany({ where: { accountId, storeId, sourceId: { in: [...removedIds] } }, data: { active: false } });
      await updateStagedProjection(tx, accountId, storeId, snapshotId, catalog, [...removedIds]);
      await fenceCrawl(tx, accountId, storeId);
      return { storeId, snapshotId, ...written, cached: false, completeness: completeness(catalog), complete: completeness(catalog) === 'COMPLETE', products: catalog.products.length, changes };
    }, { timeout: 30000 });
    // Staging is not historical evidence. Published immutable rows remain; discard redundant staging independently.
    try{await this.db.noroDataCommerceIngestBatch.deleteMany({where:{accountId,ingestId:staged.ingestId}});await this.db.$executeRaw`DELETE FROM "NoroDataCommerceEvidencePart" WHERE "accountId"=${accountId} AND "ingestId"=${staged.ingestId}`;}
    catch{return {...published,stagingCleanupPending:true};}
    return published;
  }
  async query(accountId: string, resource: string, id: string | undefined, search: URLSearchParams) {
    const q = search.get('q')?.slice(0, 200) ?? '';
    const skip = Number(search.get('offset') ?? 0);
    if (!Number.isSafeInteger(skip) || skip < 0 || skip > 10000) throw new Error('Invalid offset');
    if (resource === 'signals') return this.db.noroDataCommerceChange.findMany({ where: { accountId, storeId: search.get('storeId') || undefined, entityId: search.get('entityId') || undefined, eventType: search.get('type') || undefined }, orderBy: [{ detectedAt: 'desc' }, { id: 'asc' }], take: 50, skip });
    if (resource === 'observations' && id) {
      const from = search.get('from'); const to = search.get('to');
      if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to)))) throw new Error('Invalid observation time');
      return this.db.noroDataCommerceObservation.findMany({ where: { accountId, entityId: id, observedAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } }, orderBy: { observedAt: 'desc' }, take: 50, skip });
    }
    if (resource === 'discovery-evidence' && id) return this.db.noroDataCommerceDiscoveryEvidence.findFirst({ where: { id, accountId } });
    if (resource === 'evidence' && id) return this.db.noroDataCommerceEvidence.findFirst({ where: { id, accountId } });
    if (resource === 'snapshots' && id) return this.db.noroDataCommerceSnapshot.findMany({ where: { storeId: id, accountId }, orderBy: { observedAt: 'desc' }, take: 50, skip });
    if (resource === 'stores' && id) {
      const store = await this.db.noroDataCommerceStore.findFirst({ where: { id, accountId } });
      if (!store) return null;
      const discoveryEvidence = await this.db.noroDataCommerceDiscoveryEvidence.findMany({ where: { accountId, storeId: id }, select: { id: true, sourceUrl: true, fetchedAt: true, method: true }, take: 10 });
      return { ...store, discoveryEvidence };
    }
    if (resource === 'stores') return id ? this.db.noroDataCommerceStore.findFirst({ where: { id, accountId } }) : this.db.noroDataCommerceStore.findMany({ where: { accountId, OR: [{ name: { contains: q, mode: 'insensitive' } }, { domain: { contains: q, mode: 'insensitive' } }] }, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 50, skip });
    if (resource !== 'products') throw new Error('Unknown resource');
    if (id) {
      const product = await this.db.noroDataCommerceProduct.findFirst({ where: { id, accountId } });
      if (!product) return null;
      const history = await this.db.noroDataCommerceObservation.aggregate({ where: { accountId, entityId: id }, _min: { observedAt: true }, _max: { observedAt: true } });
      return { ...product, firstObservedAt: history._min.observedAt, lastObservedAt: history._max.observedAt };
    }
    const currency = search.get('currency') || undefined;
    const price: Prisma.DecimalNullableFilter = {};
    for (const [key, op] of [['minPrice', 'gte'], ['maxPrice', 'lte']] as const) {
      const value = search.get(key);
      if (value !== null) { if (!currency || !/^\d+(\.\d{1,8})?$/.test(value)) throw new Error('Price filters require currency and a nonnegative decimal'); price[op] = value; }
    }
    if (currency && !/^[A-Z]{3}$/.test(currency)) throw new Error('Invalid currency');
    if (price.gte && price.lte && new Prisma.Decimal(String(price.gte)).gt(String(price.lte))) throw new Error('Invalid price range');
    const sort = search.get('sort') ?? 'title';
    if (!['title', 'price_asc', 'price_desc'].includes(sort) || (sort !== 'title' && !currency)) throw new Error('Price sorting requires currency');
    return this.db.noroDataCommerceProduct.findMany({ where: { accountId, active: true, storeId: search.get('storeId') || undefined, category: search.get('category') || undefined, currency, price, title: { contains: q, mode: 'insensitive' } }, orderBy: sort === 'title' ? [{ title: 'asc' }, { id: 'asc' }] : [{ price: sort === 'price_asc' ? 'asc' : 'desc' }, { id: 'asc' }], take: 50, skip });
  }
}
