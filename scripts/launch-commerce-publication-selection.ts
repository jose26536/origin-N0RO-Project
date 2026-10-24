/** Smaller publication plan: original complete per-store bundles, never partial evidence chains. */
import { createHash } from 'node:crypto';
type RecordEntry = { sourceStoreId: string; domain: string; file: string; sha256: string; compressedBytes: number; logicalBytes: number; counts: { signal: number } };
export function selectPublicationBatch(sourceText: string, maxStores: number, requiredStoreIds: string[] = []) {
 const source = JSON.parse(sourceText) as { complete: boolean; scope: string; sourceStoreCount: number; records: RecordEntry[] };
 if (!source.complete || source.scope !== 'EVIDENCE_CHAIN_ONLY' || source.sourceStoreCount !== 1000 || source.records.length !== 1000 || !Number.isInteger(maxStores) || maxStores < 1 || maxStores > 1000) throw Error('Reviewed complete source and bounded store limit required');
 const ids = new Set(source.records.map(r => r.sourceStoreId));
 if (ids.size !== 1000 || new Set(source.records.map(r => r.domain)).size !== 1000 || requiredStoreIds.some(id => !ids.has(id)) || new Set(requiredStoreIds).size !== requiredStoreIds.length || requiredStoreIds.length > maxStores) throw Error('Unique known storefront selection required');
 const required = new Set(requiredStoreIds);
 // Existing signal presence is a publication priority, never a newly invented qualification score.
 const records = [...source.records].sort((a,b) => Number(required.has(b.sourceStoreId)) - Number(required.has(a.sourceStoreId)) || Number(b.counts.signal > 0) - Number(a.counts.signal > 0) || a.domain.localeCompare(b.domain)).slice(0,maxStores);
 return { ...source, sourceStoreCount: records.length, records, parentManifestSha256: createHash('sha256').update(sourceText).digest('hex'), publicationSelection: 'EXACT_COMPLETE_STORE_BUNDLES', selectionStoreIds: records.map(r => r.sourceStoreId), expectedSignals: records.reduce((n,r) => n + r.counts.signal,0), compressedBytes: records.reduce((n,r) => n+r.compressedBytes,0), logicalBytes: records.reduce((n,r) => n+r.logicalBytes,0), capacityStatus: 'UNVERIFIED_PHYSICAL_DATABASE_MEASUREMENT_REQUIRED' };
}
