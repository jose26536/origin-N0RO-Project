import { Prisma, type PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { Signal } from './intelligence/types';
import { auditSignal, fromRow } from './intelligence/repository';
import { signalTypes } from './intelligence/types';

export type DiscoveryStore = { id: string; name: string; domain: string; canonicalDomain: string | null; platform: string; sourceUrl: string; lastObservedAt: Date | null; updatedAt: Date };
export type DiscoveryIdentity = { storeId: string; payload: unknown; observedAt: Date };
const level = { LOW: 0, MEDIUM: 1, HIGH: 2 };
export type DiscoveryProfile = { verification: { status: string | null; observedAt: string | null; finalUrl: string | null }; catalog: { productCount: number | null; completeness: string | null; provider: string | null }; evidence: { id: string; sourceUrl: string; observedAt: string; contentHash: string; kind: string }[] };
const safeSource = (value: unknown): string | null => { try { const u = new URL(String(value)); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; } };
export function publicationProfile(current: Record<string, unknown>, evidence: DiscoveryProfile['evidence']): DiscoveryProfile {
 const v = current.verification as Record<string, unknown> | undefined, c = current.catalogReference as Record<string, unknown> | undefined;
 return { verification: { status: typeof v?.verification_status === 'string' ? v.verification_status : null, observedAt: typeof v?.verification_timestamp === 'string' && Number.isFinite(Date.parse(v.verification_timestamp)) ? v.verification_timestamp : null, finalUrl: safeSource(v?.final_url) }, catalog: { productCount: Number.isSafeInteger(c?.productCount) && Number(c?.productCount) >= 0 ? Number(c?.productCount) : null, completeness: typeof c?.originalCompleteness === 'string' ? c.originalCompleteness : null, provider: typeof c?.provider === 'string' ? c.provider : null }, evidence: evidence.filter(e => safeSource(e.sourceUrl) && e.contentHash && Number.isFinite(Date.parse(e.observedAt))) };
}
export function discoveryProjection(stores: DiscoveryStore[], identities: DiscoveryIdentity[], signals: Signal[], params: URLSearchParams) {
  const offset = Number(params.get('offset') ?? 0), limit = Number(params.get('limit') ?? 25);
  const identity = params.get('identity') ?? '', confidence = params.get('confidence') ?? '', severity = params.get('severity') ?? '', hasSignals = params.get('hasSignals') ?? '';
  const sort = params.get('sort') ?? 'confidence', type = params.get('signalType'), q = (params.get('q') ?? '').trim().toLowerCase();
  if (!Number.isInteger(offset) || offset < 0 || offset > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 50 || !['confidence', 'severity', 'newest', 'name', 'activity'].includes(sort) || !['', 'WEBSITE_CORROBORATED', 'REGISTRY_VERIFIED', 'AMBIGUOUS', 'UNRESOLVED'].includes(identity) || !['', 'LOW', 'MEDIUM', 'HIGH'].includes(confidence) || !['', 'LOW', 'MEDIUM', 'HIGH'].includes(severity) || !['', 'true', 'false'].includes(hasSignals) || (type && !signalTypes.includes(type as never)) || q.length > 200) throw Error('Invalid discovery query');
  const now = Date.now();
  const current = signals.filter(s => s.status === 'ACTIVE' && (!s.validUntil || Date.parse(s.validUntil) > now) && Date.parse(s.validFrom) <= now);
  const latest = new Map<string, DiscoveryIdentity>();
  for (const identity of identities) if (!latest.has(identity.storeId) || latest.get(identity.storeId)!.observedAt < identity.observedAt) latest.set(identity.storeId, identity);
  let rows = stores.filter(s => s.platform === 'shopify' && (!q || `${s.name} ${s.canonicalDomain ?? s.domain}`.toLowerCase().includes(q))).map(store => {
    const active = current.filter(s => s.storeId === store.id);
    const payload = latest.get(store.id)?.payload as Record<string, unknown> | undefined;
    // A historical RESOLVED label is website corroboration, never registry proof.
    const identityStatus = payload?.status === 'RESOLVED' ? (payload.registryVerified === true ? 'REGISTRY_VERIFIED' : 'WEBSITE_CORROBORATED') : payload?.status === 'AMBIGUOUS' ? 'AMBIGUOUS' : 'UNRESOLVED';
    return { ...store, companyId: typeof payload?.companyId === 'string' ? payload.companyId : null, companyName: typeof payload?.legalName === 'string' ? payload.legalName : null, identityStatus, score: null, scoreInterpretation: 'No calibrated Shopify agency qualification score is stored. Ordering uses existing factual signal confidence or severity, not buying intent.', signals: active, confidence: active.length ? active.reduce((a, s) => level[s.confidence] > level[a] ? s.confidence : a, 'LOW' as keyof typeof level) : null, severity: active.length ? active.reduce((a, s) => level[s.severity] > level[a] ? s.severity : a, 'LOW' as keyof typeof level) : null, sourceUrls: [...new Set([store.sourceUrl, ...(Array.isArray(payload?.sources) ? payload.sources.flatMap(s => typeof s === 'object' && s && 'url' in s && typeof s.url === 'string' ? [s.url] : []) : [])])].filter(url => /^https?:\/\//.test(url)), limitations: ['Storefront evidence is not legal registry verification.', 'No revenue, buyer intent, contacts or sales are inferred.', 'Only this account’s persisted records are returned.'] };
  }).filter(row => (!type || row.signals.some(s => s.signalType === type)) && (!identity || row.identityStatus === identity) && (!confidence || row.confidence === confidence) && (!severity || row.severity === severity) && (!hasSignals || (row.signals.length > 0) === (hasSignals === 'true')));
  rows.sort((a, b) => (sort === 'activity' ? b.signals.length - a.signals.length : sort === 'name' ? a.name.localeCompare(b.name) : sort === 'newest' ? (b.lastObservedAt?.getTime() ?? 0) - (a.lastObservedAt?.getTime() ?? 0) : level[b[sort as 'confidence' | 'severity'] ?? 'LOW'] - level[a[sort as 'confidence' | 'severity'] ?? 'LOW']) || a.id.localeCompare(b.id));
  return { items: rows.slice(offset, offset + limit), total: rows.length, offset, limit, scoring: 'EXISTING_SIGNAL_ORDERING_ONLY' };
}

export async function readShopifyDiscovery(db: PrismaClient, accountId: string, params: URLSearchParams) {
  discoveryProjection([], [], [], params); // Reject malformed queries before database work.
  // The corpus remains account-owned. No privileged benchmark account fallback.
  const storeId = params.get('storeId');
  // Bounded publication batches stay invisible until evidence/count reconciliation.
  // PostgreSQL evaluates the JSON flag without transferring huge catalog payloads.
  // Legacy locally observed stores have no publication flag and remain readable.
  const publishedIds = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "NoroDataCommerceStore"
    WHERE "accountId" = ${accountId} AND "platform" = 'shopify'
      AND ("current"->>'publicationState' IS NULL OR "current"->>'publicationState' = 'VERIFIED')
      ${storeId ? Prisma.sql`AND "id" = ${storeId}` : Prisma.empty}
    ORDER BY "id" LIMIT 10001
  `);
  const stores = await db.noroDataCommerceStore.findMany({ where: { accountId, platform: 'shopify', id: { in: publishedIds.map(s => s.id) } }, select: { id: true, name: true, domain: true, canonicalDomain: true, platform: true, sourceUrl: true, lastObservedAt: true, updatedAt: true }, take: 10001 });
  if (stores.length > 10000) throw Error('Discovery scope requires bounded search indexing');
  const storeIds = stores.map(s => s.id);
  const [identities, rawSignals] = await Promise.all([
    db.noroDataCommerceAssessment.findMany({ where: { accountId, storeId: { in: storeIds }, kind: 'COMPANY_RESOLUTION' }, select: { storeId: true, observedAt: true, payload: true, evidenceIds: true }, orderBy: { observedAt: 'desc' } }),
    db.noroDataCommerceSignal.findMany({ where: { accountId, storeId: { in: storeIds }, status: 'ACTIVE', OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }] } }),
  ]);
  const latestIdentities = identities.filter((identity, i) => !identities.slice(0, i).some(prior => prior.storeId === identity.storeId));
  const safeIdentities: DiscoveryIdentity[] = [];
  for (const identity of latestIdentities) {
    const payload = identity.payload as Record<string, unknown>;
    if (payload.status !== 'RESOLVED') { safeIdentities.push(identity); continue; }
    const evidence = await db.noroDataCommerceDiscoveryEvidence.findMany({ where: { accountId, storeId: identity.storeId, id: { in: identity.evidenceIds } }, select: { id: true, body: true, contentHash: true, sourceUrl: true, fetchedAt: true } });
    const valid = identity.evidenceIds.length > 0 && identity.evidenceIds.every(id => evidence.some(e => e.id === id && e.sourceUrl && Number.isFinite(e.fetchedAt.getTime()) && createHash('sha256').update(e.body).digest('hex') === e.contentHash));
    safeIdentities.push(valid ? identity : { ...identity, payload: { status: 'UNRESOLVED', limitations: ['Broken company evidence chain'] } });
  }
  const signals: Signal[] = [];
  for (const row of rawSignals) { const signal = fromRow(row as unknown as Record<string, unknown>); if ((await auditSignal(db, signal)).valid) signals.push(signal); }
  const result = discoveryProjection(stores, safeIdentities, signals, params);
  let profile: DiscoveryProfile | null = null;
  if (storeId && result.items.length === 1) {
    const metadata = await db.$queryRaw<{ verification: unknown; catalogReference: unknown }[]>(Prisma.sql`SELECT "current"->'verification' AS verification, "current"->'catalogReference' AS "catalogReference" FROM "NoroDataCommerceStore" WHERE "accountId" = ${accountId} AND "id" = ${result.items[0].id}`);
    const ids = [...new Set(result.items[0].signals.flatMap(s => s.evidenceIds))];
    const proof = ids.length ? await db.noroDataCommerceEvidence.findMany({ where: { accountId, storeId: result.items[0].id, id: { in: ids } }, select: { id: true, sourceUrl: true, fetchedAt: true, contentHash: true } }) : [];
    const identityProof = await db.noroDataCommerceDiscoveryEvidence.findMany({ where: { accountId, storeId: result.items[0].id, id: { in: latestIdentities.find(i => i.storeId === result.items[0].id)?.evidenceIds ?? [] } }, select: { id: true, sourceUrl: true, fetchedAt: true, contentHash: true } });
    profile = publicationProfile(metadata[0] ?? {}, [...proof.map(e => ({ id: e.id, sourceUrl: e.sourceUrl, observedAt: e.fetchedAt.toISOString(), contentHash: e.contentHash, kind: 'SIGNAL_SOURCE' })), ...identityProof.map(e => ({ id: e.id, sourceUrl: e.sourceUrl, observedAt: e.fetchedAt.toISOString(), contentHash: e.contentHash, kind: 'COMPANY_SOURCE' }))]);
  }
  return { ...result, profile };
}
