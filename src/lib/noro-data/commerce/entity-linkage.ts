import type { Prisma } from '@prisma/client';
import { compareRecords, shouldAutoMerge } from '../owned-network/resolve';
import type { SourceRecord } from '../owned-network/types';
import { commerceId, normalizeStoreDomain } from './identity';
// Domain identity uses the existing graph; private discovery inputs never become shared company facts.
export async function linkStoreDomain(tx: Prisma.TransactionClient, accountId: string, domain: string, sourceUrl: string) {
  domain = normalizeStoreDomain(domain);
  // Shared graph nodes contain public domain identity only; account interests stay in Commerce tables.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('commerce-domain'), hashtext(${domain}))`;
  const publicUrl = `https://${domain}`;
  let id = `domain:commerce:${commerceId(domain)}`;
  const domains = await tx.noroDataEntity.findMany({ where: { type: 'domain', OR: [{ canonicalKey: id }, { attributes: { contains: domain, mode: 'insensitive' } }] }, take: 50 });
  const reusable = domains.filter(entity => {
    if (entity.type !== 'domain') return false;
    try {
      const attributes = JSON.parse(entity.attributes);
      if (attributes.accountId || entity.storagePolicy !== 'reusable_attributed') return false;
      return typeof attributes.domain === 'string' && normalizeStoreDomain(attributes.domain) === domain;
    } catch { return false; }
  });
  if (reusable.length === 1) id = reusable[0].id;
  if (!reusable.some(entity => entity.id === id)) await tx.noroDataEntity.upsert({ where: { id }, create: { id, type: 'domain', canonicalKey: id, displayName: domain, source: 'commerce-public-domain', storagePolicy: 'reusable_attributed', attributes: JSON.stringify({ domain, sourceUrl: publicUrl }) }, update: {} });
  const companies = await tx.noroDataEntity.findMany({ where: { type: 'company' } });
  const source: SourceRecord = { sourceId: 'commerce-public-import', externalId: id, name: '', domain, identifiers: {}, observedAt: new Date().toISOString(), raw: { domain, sourceUrl: publicUrl }, costUsd: 0, contentHash: commerceId(domain) };
  const matches = companies.flatMap(company => {
    let attributes: Record<string, unknown>; try { attributes = JSON.parse(company.attributes); } catch { return []; }
    // Never link another tenant's private company.
    if (attributes.accountId || company.storagePolicy !== 'reusable_attributed') return [];
    if (typeof attributes.domain !== 'string') return [];
    let candidateDomain: string; try { candidateDomain = normalizeStoreDomain(attributes.domain); } catch { return []; }
    const record = { ...source, externalId: company.id, name: company.displayName, domain: candidateDomain };
    const match = compareRecords(source, record);
    return shouldAutoMerge(match) ? [{ company, match }] : [];
  });
  if (matches.length === 1) {
    const { company, match } = matches[0];
    await tx.noroDataRelationship.upsert({ where: { fromId_toId_kind: { fromId: id, toId: company.id, kind: 'RESOLVES_TO' } }, create: { id: commerceId(id, company.id, 'RESOLVES_TO'), fromId: id, toId: company.id, kind: 'RESOLVES_TO', confidence: match.confidence, method: 'deterministic', reason: match.matchReasons.join(','), evidence: JSON.stringify({ sourceUrl: publicUrl, domain }), canonical: true }, update: {} });
  }
  return id;
}
