import { randomUUID } from 'node:crypto';
import type { Catalog } from './types';
// New observation IDs never change source timestamps or content hashes.
export function freshEvidenceReferences(c:Catalog):Catalog {
 const ids=new Map(c.evidence.map(e=>[e.id,randomUUID()]));
 const ref=(id:string)=>{const next=ids.get(id);if(!next)throw new Error('Missing provider evidence reference');return next;};
 return {
  ...c,
  currencyResolution:c.currencyResolution?{...c.currencyResolution,evidenceIds:c.currencyResolution.evidenceIds.map(ref)}:undefined,
  evidence:c.evidence.map(e=>({...e,id:ref(e.id)})),
  homeEvidenceId:c.homeEvidenceId?ref(c.homeEvidenceId):undefined,
  storeEvidenceId:c.storeEvidenceId?ref(c.storeEvidenceId):undefined,
  accessEvidenceIds:c.accessEvidenceIds?.map(ref),
  coverage:c.coverage?{...c.coverage,evidenceIds:c.coverage.evidenceIds.map(ref)}:undefined,
  detections:c.detections?.map(d=>({...d,evidence:{...d.evidence,evidenceId:ref(d.evidence.evidenceId)}})),
  technology:c.technology?.map(t=>({...t,evidenceId:ref(t.evidenceId)})),
  providerAttempts:c.providerAttempts?.map(a=>({...a,evidenceIds:a.evidenceIds.map(ref)})),
  products:c.products.map(p=>({
   ...p,evidenceId:ref(p.evidenceId),pageEvidenceId:p.pageEvidenceId?ref(p.pageEvidenceId):undefined,
   variants:p.variants?.map(v=>({...v,evidenceId:ref(v.evidenceId)})),
   collections:p.collections.map(k=>({...k,evidenceId:k.evidenceId?ref(k.evidenceId):undefined})),
  })),
 };
}
