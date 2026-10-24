import { Prisma } from '@prisma/client';
import { commerceId } from './identity';
import { completeness, type Catalog, type Product } from './types';
import { COMMERCE_RULE_ID, COMMERCE_RULE_VERSION, productSignals } from './signals';
const json = (v: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(v));
export async function appendObservations(tx: Prisma.TransactionClient, accountId: string, storeId: string, snapshotId: string, catalog: Catalog) {
  const storeEvidence = [catalog.storeEvidenceId ?? catalog.evidence[0]?.id, catalog.homeEvidenceId, ...(catalog.detections?.map(d => d.evidence.evidenceId) ?? []), ...(catalog.coverage?.evidenceIds ?? [])].filter((s): s is string => !!s);
  const items = [{ entityId: storeId, entityType: 'store', value: { domain: catalog.domain, name: catalog.name, url: catalog.url, pageHash: catalog.pageHash, technology: catalog.technology, detections: catalog.detections, coverage: catalog.coverage }, sourceUrl: catalog.url, evidenceIds: storeEvidence }, ...catalog.products.map(p => ({ entityId: commerceId(accountId, storeId, p.id), entityType: 'product', value: p, sourceUrl: p.url ?? catalog.url, evidenceIds: [...new Set([p.evidenceId, p.pageEvidenceId, ...p.collections.map(c => c.evidenceId), ...(p.variants ?? []).map(v => v.evidenceId)].filter((s): s is string => !!s))] }))];
  // Evidence must belong to the same account and store, even when a legacy observation is backfilled.
  const ids = [...new Set(items.flatMap(i => i.evidenceIds))];
  const linked = await tx.noroDataCommerceEvidence.count({ where: { accountId, storeId, id: { in: ids } } });
  if (linked !== ids.length || items.some(i => !i.evidenceIds.length)) throw new Error('Invalid observation evidence linkage');
  const observations = items.map(i => ({ ...i, id: commerceId(accountId, snapshotId, i.entityId), accountId, storeId, snapshotId, observedAt: new Date(catalog.observedAt), value: json(i.value), method: catalog.provider, confidence: 1, reliability: 'DIRECT_PUBLIC_SOURCE', completeness: completeness(catalog) }));
  await tx.noroDataCommerceObservation.createMany({ data: observations });
  return observations;
}
export async function appendObservedSignals(tx: Prisma.TransactionClient, accountId: string, storeId: string, snapshotId: string, catalog: Catalog) {
  const previous = await tx.noroDataCommerceObservation.findMany({ where: { accountId, storeId, entityType: 'product', method: catalog.provider }, orderBy: { observedAt: 'desc' }, distinct: ['entityId'] });
  const baseline = await tx.noroDataCommerceSnapshot.findFirst({where:{accountId,storeId,id:{not:snapshotId},complete:true,completeness:'COMPLETE',catalog:{path:['provider'],equals:catalog.provider}},orderBy:{observedAt:'desc'}});
  const old = new Map(previous.map(o => [o.entityId, o]));
  const observations = await appendObservations(tx, accountId, storeId, snapshotId, catalog);
  const events = observations.filter(o => o.entityType === 'product').flatMap(o => {
    const before = old.get(o.entityId); const after = o.value as unknown as Product;
    return productSignals(before?.value as unknown as Product | undefined, after, !!baseline).map(eventType => ({ id: commerceId(accountId, o.id, eventType, COMMERCE_RULE_VERSION), accountId, storeId, entityId: o.entityId, eventType, previousValue: before?.value ?? Prisma.JsonNull, newValue: o.value, detectedAt: new Date(catalog.observedAt), beforeObservationId: before?.id ?? null, afterObservationId: o.id, evidenceIds: [...new Set([...(before?.evidenceIds ?? []), ...o.evidenceIds])], ruleId: COMMERCE_RULE_ID, ruleVersion: COMMERCE_RULE_VERSION }));
  });
  if (events.length) await tx.noroDataCommerceChange.createMany({ data: events });
  return { observations: observations.length, events: events.length };
}
