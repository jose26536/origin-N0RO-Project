import {normalizeStoreDomain} from '../identity';
import type {Catalog} from '../types';
import type {Observation} from './types';
export type CohortMember={storeId:string;accountId:string;domain:string};
export function assertCohort(members:CohortMember[],actual:{id:string;accountId:string;domain:string;platform:string}[]){
 if(members.length!==500||new Set(members.map(s=>s.storeId)).size!==500||actual.length!==500)throw Error('Exact original 500 required');
 for(const s of members){const a=actual.find(a=>a.id===s.storeId&&a.accountId===s.accountId);if(!a||a.platform!=='shopify'||normalizeStoreDomain(a.domain)!==normalizeStoreDomain(s.domain))throw Error('Cohort identity mismatch');}
}
export function assertFresh(c:Catalog,startedAt:string,previousAt:string|null){
 const t=Date.parse(c.observedAt);if(!Number.isFinite(Date.parse(startedAt))||previousAt&&!Number.isFinite(Date.parse(previousAt))||!Number.isFinite(t)||t<Date.parse(startedAt)||t>Date.now()+1000||previousAt&&t<=Date.parse(previousAt))throw Error('Not a fresh observation');
 if(!c.evidence.length||c.evidence.some(e=>!Number.isFinite(Date.parse(e.fetchedAt))||Date.parse(e.fetchedAt)<Date.parse(startedAt)))throw Error('Cached/copied evidence is not fresh history');
}
export function comparablePair(before:Observation|null,after:Observation|null,canonicalDomain:string){
 const result=(classification:string,reason:string)=>({classification,reason,ruleVersion:'commerce-history-comparability-v1',beforeObservationId:before?.id??null,afterObservationId:after?.id??null});
 if(!before||!after)return result('INSUFFICIENT_HISTORY','Missing durable T0 or fresh T1 anchor');
 if(before.accountId!==after.accountId||before.storeId!==after.storeId)return result('NOT_COMPARABLE','Tenant/store mismatch');
 if(!Number.isFinite(Date.parse(before.observedAt))||!Number.isFinite(Date.parse(after.observedAt))||Date.parse(before.observedAt)>=Date.parse(after.observedAt))return result('NOT_COMPARABLE','Non-increasing/invalid timestamps');
 if(before.method!==after.method)return result('NOT_COMPARABLE','Provider semantics differ');
 for(const o of [before,after]){try{if(normalizeStoreDomain(String(o.value.domain))!==normalizeStoreDomain(canonicalDomain))return result('NOT_COMPARABLE','Canonical identity mismatch');const identity=o.value.identity as Catalog['identity'];if(identity&&normalizeStoreDomain(identity.canonicalDomain)!==normalizeStoreDomain(canonicalDomain))return result('NOT_COMPARABLE','Unresolved redirect identity');}catch{return result('NOT_COMPARABLE','Invalid canonical identity');}}
 if(!before.evidenceIds.length||!after.evidenceIds.length)return result('NOT_COMPARABLE','Missing evidence');
 if([before,after].some(o=>!['COMPLETE','PARTIAL'].includes(o.completeness)))return result('NOT_COMPARABLE','Failed/blocked/unknown completeness');
 return [before,after].every(o=>o.completeness==='COMPLETE')?result('COMPARABLE_COMPLETE','Same identity/provider; complete comparable observations'):result('COMPARABLE_PARTIAL_SAFE','Positive overlapping facts only; absence-based changes prohibited');
}
