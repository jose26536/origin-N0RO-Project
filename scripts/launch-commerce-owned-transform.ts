/** Offline import transformation. Never opens a database or performs a network request. */
import { createHash } from 'node:crypto';
import { digest, stable, EVENT_VERSION } from '../src/lib/noro-data/commerce/intelligence/events';
import { fingerprintFor } from '../src/lib/noro-data/commerce/intelligence/signals';
import type { Signal } from '../src/lib/noro-data/commerce/intelligence/types';

export type Row = Record<string, any>;
export const ownedTables = ['store','product','snapshot','evidence','discoveryEvidence','observation','change','assessment','alias','signal'] as const;
export type Bundle = Record<typeof ownedTables[number], Row[]>;
export const idFor = (account:string, table:string, id:string) => digest(['commerce-account-publication-v1',account,table,id]);
const rawKeys = new Set(['body','contentHash','sha256','sourceUrl','url','sourceId','sourceUrls','explanationFacts','sourceSnapshotId','sourceAssessmentId','sourceStoreId','sourceCatalogHash','sourcePayloadHash']);
function mapped(value:any, ids:Map<string,string>, key=''):any {
  if (rawKeys.has(key)) return value;
  if (typeof value==='string') return ids.get(value) ?? value;
  if (Array.isArray(value)) return value.map(v=>mapped(v,ids,key));
  if (value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,mapped(v,ids,k)]));
  return value;
}
export function validateBundle(b:Bundle) {
  if(b.store.length!==1)throw Error('Exactly one source store required');
  const s=b.store[0], account=s.accountId, store=s.id;
  const by=(table:keyof Bundle)=>new Map(b[table].map(r=>[table==='signal'?r.signalId:r.id,r]));
  for(const t of ownedTables) {
    if(by(t).size!==b[t].length)throw Error('Duplicate '+t+' IDs');
    for(const r of b[t])if(r.accountId!==account || t!=='store'&&r.storeId!==store)throw Error('Tenant/store mismatch '+t);
  }
  const snapshots=by('snapshot'), observations=by('observation'), evidence=by('evidence'), legal=by('discoveryEvidence'), events=by('change');
  const hasEvidence=(id:string)=>evidence.has(id)||legal.has(id);
  for(const r of [...b.evidence,...b.observation])if(!snapshots.has(r.snapshotId))throw Error('Orphan snapshot');
  for(const r of [...b.evidence,...b.discoveryEvidence]) {
    if(!/^https?:\/\//.test(r.sourceUrl)||!Number.isFinite(Date.parse(r.fetchedAt)))throw Error('Missing source metadata');
    if(createHash('sha256').update(r.body).digest('hex')!==r.contentHash)throw Error('Evidence hash mismatch');
  }
  for(const r of [...b.observation,...b.change,...b.assessment,...b.alias])if(!Array.isArray(r.evidenceIds)||r.evidenceIds.some((id:string)=>!hasEvidence(id)))throw Error('Orphan evidence');
  for(const r of b.change)if(!observations.has(r.afterObservationId)||r.beforeObservationId&&!observations.has(r.beforeObservationId))throw Error('Orphan event observation');
  for(const r of b.signal) {
    if(fingerprintFor(r as Signal)!==r.signalFingerprint||digest(['signal',r.signalFingerprint])!==r.signalId)throw Error('Invalid original signal identity');
    if(!r.eventIds.length||!r.observationIds.length||!r.evidenceIds.length)throw Error('Empty signal lineage');
    if(r.eventIds.some((id:string)=>!events.has(id))||r.observationIds.some((id:string)=>!observations.has(id))||r.evidenceIds.some((id:string)=>!evidence.has(id)))throw Error('Broken signal lineage');
    for(const id of r.eventIds){const e=events.get(id)!;if(!r.observationIds.includes(e.afterObservationId)||e.beforeObservationId&&!r.observationIds.includes(e.beforeObservationId)||e.evidenceIds.some((x:string)=>!r.evidenceIds.includes(x)))throw Error('Incomplete event lineage');}
    for(const id of r.observationIds)if(observations.get(id)!.evidenceIds.some((x:string)=>!r.evidenceIds.includes(x)))throw Error('Incomplete observation lineage');
    if(r.supersedesId&&!by('signal').has(r.supersedesId))throw Error('Missing signal predecessor');
  }
  return {storeId:store,accountId:account,counts:Object.fromEntries(ownedTables.map(t=>[t,b[t].length]))};
}
export function transformBundle(source:Bundle, account:string) {
  if(!/^acct_[a-zA-Z0-9_-]+$/.test(account))throw Error('Explicit product account ID required');
  validateBundle(source);
  const oldAccount=source.store[0].accountId, ids=new Map<string,string>([[oldAccount,account]]);
  for(const table of ownedTables.filter(t=>t!=='signal'&&t!=='change'))for(const r of source[table])ids.set(r.id,idFor(account,table,r.id));
  // Compact research publication may not materialize Product projection rows.
  for(const r of source.observation)if(r.entityType==='product'&&!ids.has(r.entityId))ids.set(r.entityId,idFor(account,'product',r.entityId));
  // Recompute Phase 2 event identities from the exact remapped factual inputs.
  for(const original of source.change){const r=mapped(original,ids);ids.set(original.id,r.ruleVersion===EVENT_VERSION?digest([account,r.storeId,r.eventType,EVENT_VERSION,r.beforeObservationId??null,r.afterObservationId,r.previousValue,r.newValue]):idFor(account,'change',original.id));}
  for(const original of source.signal){const r=mapped(original,ids);r.signalFingerprint=fingerprintFor(r);ids.set(original.signalId,digest(['signal',r.signalFingerprint]));}
  const result=Object.fromEntries(ownedTables.map(t=>[t,source[t].map(r=>mapped(r,ids))])) as Bundle;
  for(const r of result.signal){r.signalFingerprint=fingerprintFor(r as Signal);r.signalId=digest(['signal',r.signalFingerprint]);}
  // Import is publication of historical facts, never enrollment in an active crawler.
  result.store[0].monitoringStatus='PAUSED';result.store[0].crawlStatus='IDLE';result.store[0].crawlFailureReason=null;
  validateBundle(result);
  return {bundle:result,contentHash:digest(result),idMap:Object.fromEntries(ids),policy:'account-owned-v1',sourceContentHash:digest(source)};
}
export function equalRow(a:Row,b:Row){return stable(a)===stable(b);}
