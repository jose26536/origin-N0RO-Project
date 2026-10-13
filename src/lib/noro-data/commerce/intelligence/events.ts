import { createHash } from 'node:crypto';
import type { Observation, Event, EventType } from './types';
export function stable(value:unknown):string { if(value===null||typeof value!=='object')return JSON.stringify(value)??'null'; if(Array.isArray(value))return '['+value.map(stable).join(',')+']'; return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+stable(v)).join(',')+'}'; }
export const digest=(v:unknown)=>createHash('sha256').update(stable(v)).digest('hex');
export const EVENT_VERSION='commerce-intelligence-events-v1';
const unique=(a:string[])=>[...new Set(a)].sort();
const equal=(a:unknown,b:unknown)=>stable(a)===stable(b);
export function monetary(a:Record<string,unknown>,b:Record<string,unknown>):boolean { return typeof a.currency==='string'&&/^[A-Z]{3}$/.test(a.currency)&&a.currency===b.currency&&!['CURRENCY_CONFLICT','CURRENCY_UNAVAILABLE'].includes(String(a.currencyStatus))&&!['CURRENCY_CONFLICT','CURRENCY_UNAVAILABLE'].includes(String(b.currencyStatus))&&typeof a.price==='string'&&typeof b.price==='string'&&/^\d+(\.\d+)?$/.test(a.price)&&/^\d+(\.\d+)?$/.test(b.price); }
// Decimal prices are compared using exact integer minor scales, never floating point.
export function moneyCompare(a:string,b:string){const scale=Math.max((a.split('.')[1]??'').length,(b.split('.')[1]??'').length);const n=(s:string)=>BigInt(s.replace('.',''))*BigInt(10)**BigInt(scale-(s.split('.')[1]??'').length);return n(a)<n(b)?-1:n(a)>n(b)?1:0;}
export function compareObservations(before:Observation[]|null,after:Observation[]):Event[]{
 if(!after.length)return [];const anchor=after.find(o=>o.entityType==='store');if(!anchor)return [];
 if(after.some(o=>o.accountId!==anchor.accountId||o.storeId!==anchor.storeId||o.snapshotId!==anchor.snapshotId||o.observedAt!==anchor.observedAt||o.method!==anchor.method||o.completeness!==anchor.completeness||!o.evidenceIds.length))throw Error('Invalid observation context');
 if(new Set(after.map(o=>o.entityId)).size!==after.length)throw Error('Duplicate observation entity');
 const oldAnchor=before?.find(o=>o.entityType==='store');
 if(before&&(!oldAnchor||before.some(o=>o.accountId!==anchor.accountId||o.storeId!==anchor.storeId||o.snapshotId!==oldAnchor.snapshotId||o.observedAt!==oldAnchor.observedAt||o.method!==oldAnchor.method||o.completeness!==oldAnchor.completeness)||oldAnchor.method!==anchor.method||Date.parse(oldAnchor.observedAt)>=Date.parse(anchor.observedAt)))throw Error('Incompatible observations');
 const comparable=!!oldAnchor&&oldAnchor.completeness==='COMPLETE'&&anchor.completeness==='COMPLETE';
 const products=new Map((before??[]).filter(o=>o.entityType==='product').map(o=>[o.entityId,o])); const result:Event[]=[];
 const emit=(type:EventType,a:Observation,b:Observation|null,previous:unknown=b?.value??null,next:unknown=a.value)=>{if(!a.evidenceIds.length||b&&!b.evidenceIds.length)return;result.push({id:digest([anchor.accountId,anchor.storeId,type,EVENT_VERSION,b?.id??null,a.id,previous,next]),accountId:anchor.accountId,storeId:anchor.storeId,entityId:type==='PRODUCT_REMOVED'?b!.entityId:a.entityId,eventType:type,detectedAt:anchor.observedAt,beforeObservationId:b?.id??null,afterObservationId:a.id,evidenceIds:unique([...a.evidenceIds,...(b?.evidenceIds??[])]),previousValue:previous,newValue:next,ruleId:'commerce-intelligence-observed-diff',ruleVersion:EVENT_VERSION});};
 const usable=(o:Observation)=>['COMPLETE','PARTIAL'].includes(o.completeness);
 for(const a of after.filter(o=>o.entityType==='product'&&usable(o))){ const b=products.get(a.entityId);if(!b){emit(comparable?'PRODUCT_ADDED':'FIRST_OBSERVED_PRODUCT',a,comparable?oldAnchor!:null);continue;}if(!usable(b))continue;
 if(monetary(b.value,a.value)&&moneyCompare(String(b.value.price),String(a.value.price))!==0){emit('PRICE_CHANGED',a,b);emit(moneyCompare(String(b.value.price),String(a.value.price))<0?'PRICE_INCREASE':'PRICE_DECREASE',a,b);}
 if(typeof a.value.title==='string'&&typeof b.value.title==='string'&&!equal(a.value.title,b.value.title))emit('PRODUCT_TITLE_CHANGED',a,b,b.value.title,a.value.title);
 if(typeof a.value.available==='boolean'&&typeof b.value.available==='boolean'&&a.value.available!==b.value.available)emit('PRODUCT_AVAILABILITY_CHANGED',a,b,b.value.available,a.value.available);
 const collections=(v:unknown)=>Array.isArray(v)?v.map(c=>({id:c.id,title:c.title,handle:c.handle})).sort((x,y)=>stable(x).localeCompare(stable(y))):[];
 if(comparable&&Array.isArray(a.value.collections)&&Array.isArray(b.value.collections)&&!equal(collections(a.value.collections),collections(b.value.collections)))emit('COLLECTION_CHANGED',a,b,b.value.collections,a.value.collections);
 const av=(a.value.variants??[]) as Record<string,unknown>[];const bv=(b.value.variants??[]) as Record<string,unknown>[];
 const bm=new Map(bv.map(v=>[v.id,v]));for(const v of av){const prior=bm.get(v.id);if(!prior){if(comparable&&b.value.variantsComplete===true&&a.value.variantsComplete===true)emit('VARIANT_ADDED',a,b,null,v);continue;}if(monetary(prior,v)&&typeof prior.compareAtPrice==='string'&&typeof v.compareAtPrice==='string'&&/^\d+(\.\d+)?$/.test(prior.compareAtPrice)&&/^\d+(\.\d+)?$/.test(v.compareAtPrice)){const prev=moneyCompare(String(prior.price),prior.compareAtPrice)<0;const next=moneyCompare(String(v.price),v.compareAtPrice)<0;if((prev||next)&&(prev!==next||moneyCompare(String(prior.price),String(v.price))!==0||moneyCompare(prior.compareAtPrice,v.compareAtPrice)!==0))emit('DISCOUNT_CHANGED',a,b,prior,v);}}
 if(comparable&&a.value.variantsComplete===true&&b.value.variantsComplete===true)for(const v of bv)if(!av.some(x=>x.id===v.id))emit('VARIANT_REMOVED',a,b,v,null);
 }
 if(comparable){const ids=new Set(after.filter(o=>o.entityType==='product').map(o=>o.entityId));for(const b of products.values())if(!ids.has(b.entityId))emit('PRODUCT_REMOVED',anchor,b,b.value,null);}
 if(oldAnchor&&usable(anchor)&&usable(oldAnchor)){
 type D={kind:string;detected:boolean;value:string;confidence:number;evidence:{evidenceId:string}};
 const current=(anchor.value.detections??[]) as D[];const prior=(oldAnchor.value.detections??[]) as D[];
 for(const d of current.filter(d=>['theme','app','pixel'].includes(d.kind)&&d.detected&&d.value&&d.value!=='UNKNOWN'&&d.confidence>=0.9&&anchor.evidenceIds.includes(d.evidence.evidenceId))){const matching=prior.filter(p=>p.kind===d.kind&&p.detected&&p.confidence>=0.9&&oldAnchor.evidenceIds.includes(p.evidence.evidenceId));if(d.kind==='theme'){if(matching.length===1&&current.filter(p=>p.kind==='theme'&&p.detected).length===1&&matching[0].value!==d.value)emit('THEME_CHANGED',anchor,oldAnchor,matching[0].value,d.value);}else if(!matching.some(p=>p.value===d.value))emit(d.kind==='app'?'APP_DETECTED':'PIXEL_DETECTED',anchor,oldAnchor,null,d.value);}
 // HTML non-detection is not absence evidence. APP_REMOVED/PIXEL_REMOVED deliberately suppressed.
 }
 return result;
}
