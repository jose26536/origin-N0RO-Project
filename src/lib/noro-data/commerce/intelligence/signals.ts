import type { Event, Observation, Signal, SignalType, Level, WhyNow } from './types';
import { digest,stable } from './events';
export const RULE_VERSION='commerce-signals-v1';
export type Policy={version:string;ttlSeconds:Partial<Record<SignalType,number>>};
export const DEFAULT_POLICY:Policy={version:'commerce-lifecycle-v1-uncalibrated',ttlSeconds:{}};
export const limitations=['Observed catalog activity is not evidence of revenue, sales, demand, growth or buying intent.','Severity is a conservative product policy; statistical calibration is limited.','Lifecycle calibration required: no expiry interval is claimed unless configured.'];
// Modern immutable store observations already record every provider product ID.
// Its cardinality is equivalent to the full product-observation group, while an
// evidence-chain publication can omit unrelated product payloads. No estimate.
export function observedCatalogCount(snapshotId:string,observations:Observation[]){
 const anchor=observations.find(o=>o.snapshotId===snapshotId&&o.entityType==='store');
 const ids=anchor?.value.observedProductIds;
 if(ids!==undefined){
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!id))throw Error('Invalid observed catalog product IDs');
  const identities=new Set(ids);if(identities.size!==ids.length)throw Error('Invalid observed catalog product IDs');
  const supplied=observations.filter(o=>o.snapshotId===snapshotId&&o.entityType==='product');
  if(supplied.length>ids.length||supplied.some(o=>typeof o.value.id!=='string'||!identities.has(o.value.id)))throw Error('Observed catalog product IDs conflict');
  return ids.length;
 }
 return observations.filter(o=>o.snapshotId===snapshotId&&o.entityType==='product').length;
}
export function confidence(observations:Observation[]):Level {if(observations.length<2||observations.some(o=>!o.evidenceIds.length))return 'LOW';const complete=observations.every(o=>o.completeness==='COMPLETE');const sources=observations.every(o=>o.method===observations[0].method);return complete&&sources?'HIGH':'MEDIUM';}
// Versioned editorial materiality, not a calibrated statistical score. 50%/10% of a catalog
// are explicit conservative review thresholds; history-based acceleration remains LOW.
export function severity(relative:number|null):Level {return relative===null?'LOW':relative>=0.5?'HIGH':relative>=0.1?'MEDIUM':'LOW';}
export function signalStatus(s:Signal,at:string){return s.status==='SUPERSEDED'?'SUPERSEDED':s.validUntil&&Date.parse(s.validUntil)<=Date.parse(at)?'EXPIRED':s.status;}
export function fingerprintFor(s:Pick<Signal,'accountId'|'storeId'|'signalType'|'ruleVersion'|'policyVersion'|'windowStart'|'windowEnd'|'eventIds'|'observationIds'|'evidenceIds'|'featureValues'|'validUntil'|'domainId'|'companyId'>){return digest({accountId:s.accountId,storeId:s.storeId,type:s.signalType,rule:s.ruleVersion,policy:s.policyVersion,window:[s.windowStart,s.windowEnd],eventIds:[...s.eventIds].sort(),observationIds:[...s.observationIds].sort(),evidenceIds:[...s.evidenceIds].sort(),features:s.featureValues,validUntil:s.validUntil,domainId:s.domainId,companyId:s.companyId});}
const dimension=(e:Event)=>['PRICE_CHANGED','DISCOUNT_CHANGED'].includes(e.eventType)?'PRICING':e.eventType;
const independentEvents=(events:Event[])=>[...new Map(events.filter(e=>!['FIRST_OBSERVED_PRODUCT','PRICE_INCREASE','PRICE_DECREASE'].includes(e.eventType)).sort((a,b)=>a.id.localeCompare(b.id)).map(e=>[[e.entityId,dimension(e)].join(':'),e] as const)).values()];
export function generateSignals(events:Event[],observations:Observation[],context:{accountId:string;storeId:string;domainId?:string|null;companyId?:string|null;generatedAt:string},policy:Policy=DEFAULT_POLICY):Signal[]{
 if(events.some(e=>e.accountId!==context.accountId||e.storeId!==context.storeId)||observations.some(o=>o.accountId!==context.accountId||o.storeId!==context.storeId))throw Error('Tenant context mismatch');
 const byId=new Map(observations.map(o=>[o.id,o]));if(events.some(e=>!byId.has(e.afterObservationId)||e.beforeObservationId&&!byId.has(e.beforeObservationId)||!e.evidenceIds.length))throw Error('Broken evidence input');
 const stores=observations.filter(o=>o.entityType==='store').sort((a,b)=>a.observedAt.localeCompare(b.observedAt));const out:Signal[]=[];
 // Windows are consecutive observation intervals, not arbitrary rolling-day windows.
 for(let i=1;i<stores.length;i++){const b=stores[i-1],a=stores[i];if(b.method!==a.method||b.observedAt===a.observedAt)continue;const es=events.filter(e=>e.detectedAt===a.observedAt&&e.eventType!=='FIRST_OBSERVED_PRODUCT');const count=(id:string)=>observedCatalogCount(id,observations);const size=count(b.snapshotId);const complete=b.completeness==='COMPLETE'&&a.completeness==='COMPLETE';
 const emit=(type:SignalType,selected:Event[],features:Record<string,unknown>,fact:string,relative:number|null)=>{if(!selected.length)return;const eventIds=[...new Set(selected.map(e=>e.id))].sort();const observationIds=[...new Set([b.id,a.id,...selected.flatMap(e=>[e.beforeObservationId,e.afterObservationId].filter((x):x is string=>!!x))])].sort();const used=observationIds.map(id=>byId.get(id)!);const evidenceIds=[...new Set([...used.flatMap(o=>o.evidenceIds),...selected.flatMap(e=>e.evidenceIds)])].sort();const identity={accountId:context.accountId,storeId:context.storeId,type,rule:RULE_VERSION,policy:policy.version,window:[b.observedAt,a.observedAt],eventIds,observationIds,evidenceIds,features};const fingerprint=digest({...identity,lifecycleTtl:policy.ttlSeconds[type]??null});const ttl=policy.ttlSeconds[type];if(ttl!==undefined&&(!Number.isFinite(ttl)||ttl<=0))throw Error('Invalid lifecycle policy');out.push({signalId:digest(['signal',fingerprint]),accountId:context.accountId,storeId:context.storeId,domainId:context.domainId??null,companyId:context.companyId??null,signalType:type,signalVersion:'1',ruleVersion:RULE_VERSION,policyVersion:policy.version,generatedAt:context.generatedAt,windowStart:b.observedAt,windowEnd:a.observedAt,validFrom:a.observedAt,validUntil:ttl?new Date(Date.parse(a.observedAt)+ttl*1000).toISOString():null,status:'ACTIVE',confidence:confidence(used),severity:severity(relative),featureValues:features,observationIds,eventIds,evidenceIds,explanationFacts:[fact],signalFingerprint:fingerprint,supersedesId:null,createdAt:context.generatedAt,updatedAt:context.generatedAt});};
 const adds=es.filter(e=>e.eventType==='PRODUCT_ADDED'),removes=es.filter(e=>e.eventType==='PRODUCT_REMOVED'),prices=es.filter(e=>e.eventType==='PRICE_CHANGED'),discounts=es.filter(e=>e.eventType==='DISCOUNT_CHANGED'),tech=es.filter(e=>['THEME_CHANGED','APP_DETECTED','PIXEL_DETECTED'].includes(e.eventType));
 const relative=(n:number)=>size>0?n/size:null;
 if(complete&&adds.length>removes.length)emit('CATALOG_EXPANSION',[...adds,...removes],{beforeCount:size,afterCount:count(a.snapshotId),netChange:adds.length-removes.length},`${adds.length-removes.length} net observed catalog additions across complete comparable observations.`,relative(adds.length-removes.length));
 if(complete&&removes.length>adds.length)emit('CATALOG_CONTRACTION',[...adds,...removes],{beforeCount:size,afterCount:count(a.snapshotId),netChange:removes.length-adds.length},`${removes.length-adds.length} net observed catalog removals across complete comparable observations.`,relative(removes.length-adds.length));
 if(adds.length>=2)emit('PRODUCT_LAUNCH_ACTIVITY',adds,{productAdditions:adds.length},`${adds.length} genuine observed product additions; commercial launch success is unknown.`,relative(adds.length));
 if(prices.length>=2)emit('PRICING_ACTIVITY',prices,{confirmedPriceChanges:prices.length},`${prices.length} confirmed same-currency product price changes.`,relative(new Set(prices.map(e=>e.entityId)).size));
 if(discounts.length)emit('DISCOUNT_ACTIVITY',discounts,{discountChanges:discounts.length},`${discounts.length} observed changes to valid price/compare-at-price relationships.`,relative(new Set(discounts.map(e=>e.entityId)).size));
 if(tech.length)emit('TECHNOLOGY_CHANGE',tech,{technologyChanges:tech.length},`${tech.length} evidence-backed technology detections or changes.`,null);
 // Generic price + direction are one change. Same entity/event dimension is counted once.
 const independent=independentEvents(es);const kinds=new Set(independent.map(dimension));
 if(independent.length>=2&&kinds.size>=2)emit('HIGH_CHANGE_ACTIVITY',independent,{independentChanges:independent.length,changeTypes:[...kinds].sort()},`${independent.length} verified independent changes across ${kinds.size} change types.`,relative(new Set(independent.filter(e=>e.entityId!==context.storeId).map(e=>e.entityId)).size));
 if(i>=2){const prior=stores[i-2];const previous=independentEvents(events.filter(e=>e.detectedAt===b.observedAt));const oldHours=(Date.parse(b.observedAt)-Date.parse(prior.observedAt))/3600000;const hours=(Date.parse(a.observedAt)-Date.parse(b.observedAt))/3600000;if(prior.method===b.method&&[prior,b,a].every(o=>o.completeness==='COMPLETE')&&oldHours>0&&hours>0&&previous.length>0&&independent.length/hours>previous.length/oldHours)emit('STORE_ACTIVITY_ACCELERATION',[...previous,...independent],{previousChanges:previous.length,currentChanges:independent.length,previousHours:oldHours,currentHours:hours},'Verified change rate increased against this store’s own previous comparable interval; business growth is unknown.',null);}
 }
 return out.map(s=>{const signalFingerprint=fingerprintFor(s);return {...s,signalFingerprint,signalId:digest(['signal',signalFingerprint])};});
}
export function whyNow(s:Signal):WhyNow{return {signalId:s.signalId,headline:'Verified observations in this window make this store worth reviewing.',facts:s.explanationFacts,window:{start:s.windowStart,end:s.windowEnd},evidenceIds:s.evidenceIds,confidence:s.confidence,limitations};}
export function logicalIdentity(s:Signal){return stable([s.accountId,s.storeId,s.signalType,s.ruleVersion,s.windowStart,s.windowEnd,s.eventIds,s.observationIds,s.featureValues]);}
