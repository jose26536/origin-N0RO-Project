import { createHash } from 'node:crypto';
import { z } from 'zod';
import { PublicReader, PublicFetchError } from './public-fetch';
import { detectPublicTechnology } from './detectors';
import { measureCompleteness, sitemapCatalog } from './coverage-measurements';
import { freshEvidenceReferences } from './provenance';
import { normalizeStoreDomain } from './identity';
import type { Catalog, CommerceProvider, Evidence, Product } from './types';
export const publicVisibleText=(body:string)=>body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const id=z.union([z.string().min(1),z.number().int().nonnegative()]).transform(String);
const amount=z.union([z.string().regex(/^\d+(?:\.\d+)?$/),z.number().nonnegative().finite()]).transform(String);
const variant=z.object({id,title:z.string(),price:amount,compare_at_price:amount.nullish(),sku:z.string().nullish(),available:z.boolean().optional()});
const product=z.object({id,title:z.string(),handle:z.string().min(1).max(500).regex(/^[^/?#\s]+$/).refine(s=>s!=='.'&&s!=='..'),body_html:z.string().nullish(),product_type:z.string().optional(),vendor:z.string().optional(),variants:z.array(variant).min(1)});
export const productsDocument=z.object({products:z.array(product)});
export const collectionsDocument=z.object({collections:z.array(z.object({id,title:z.string(),handle:z.string().min(1).max(500).regex(/^[^/?#\s]+$/).refine(s=>s!=='.'&&s!=='..')}))});
export function parsePublicProducts(body:string,origin:string,evidenceId:string,currency:string|null):Product[]{
 if(currency!==null&&!/^[A-Z]{3}$/.test(currency))throw new Error('Public price currency unknown');
 return productsDocument.parse(JSON.parse(body)).products.map(p=>{const variants=p.variants.map(v=>({id:`gid://shopify/ProductVariant/${v.id}`,title:v.title,price:currency===null?null:v.price,currency,compareAtPrice:currency===null?null:v.compare_at_price??null,sku:v.sku,available:v.available,evidenceId}));
  // Decimal comparison without floating-point conversion.
  const minimum=p.variants.reduce((a,b)=>decimalLess(b.price,a.price)?b:a);
  return{id:`gid://shopify/Product/${p.id}`,title:p.title,handle:p.handle,description:publicVisibleText(p.body_html??''),category:p.product_type??'',vendor:p.vendor??'',url:`${origin}/products/${encodeURIComponent(p.handle)}`,price:currency===null?null:minimum.price,currency,variants,variantsComplete:variants.length<250,available:variants.some(v=>v.available===true)?true:variants.every(v=>v.available===false)?false:undefined,collections:[],evidenceId};
 });
}
export function decimalLess(a:string,b:string){const parts=(s:string)=>s.split('.');const[ai,af='']=parts(a);const[bi,bf='']=parts(b);const n=Math.max(af.length,bf.length);return BigInt(ai+af.padEnd(n,'0'))<BigInt(bi+bf.padEnd(n,'0'));}
export async function publicProductPages(reader:PublicReader,origin:string,maxPages=30,path='/products.json'){const rows:z.infer<typeof product>[]=[];const sources:Evidence[]=[];const seen=new Set<string>();let exhausted=false;let pageSize=250;let interruptedReason:string|undefined;const started=Date.now();
 for(let page=1;page<=maxPages;page++){if(Date.now()-started>120000){interruptedReason='PUBLIC_PAGINATION_TIME_BOUND';break;}let e:Evidence;try{e=await reader.read(`${origin}${path}?limit=${pageSize}&page=${page}`);}catch(error){
  // Reduce the first page only. Changing page size after progress would overlap/skip products.
  if(!sources.length&&page===1&&error instanceof PublicFetchError&&error.message==='Source byte limit reached'&&pageSize>25){pageSize=pageSize===250?100:pageSize===100?50:25;page--;continue;}
  if(!sources.length)throw error;interruptedReason=error instanceof Error?error.message:'Public pagination interrupted';break;
 }const data=productsDocument.parse(JSON.parse(e.body));sources.push(e);for(const p of data.products){if(seen.has(p.id))throw new Error('Repeated/overlapping public product pagination');seen.add(p.id);rows.push(p);}if(data.products.length<pageSize){exhausted=true;break;}}
 return{rows,sources,exhausted,pageSize,interruptedReason};
}
export async function publicCollectionPages(reader:PublicReader,origin:string,maxPages=10){const rows:z.infer<typeof collectionsDocument>['collections']=[];const sources:Evidence[]=[];const seen=new Set<string>();let exhausted=false;
 for(let page=1;page<=maxPages;page++){const e=await reader.read(`${origin}/collections.json?limit=250&page=${page}`);sources.push(e);const data=collectionsDocument.parse(JSON.parse(e.body));for(const c of data.collections){if(seen.has(c.id))throw new Error('Repeated public collection pagination');seen.add(c.id);rows.push(c);}if(data.collections.length<250){exhausted=true;break;}}return{rows,sources,exhausted};
}
export class PublicJsonProvider implements CommerceProvider {
 constructor(readonly reader?:PublicReader,private maxPages=30){}
 async crawl(input:string,refresh=false):Promise<Catalog>{
  const reader=this.reader??new PublicReader();
  if(refresh&&this.reader) reader.clearResponseCache();
  const before=new Set(reader.allEvidence().map(e=>e.id));const home=await reader.read(new URL(input).origin,{},true);let origin=new URL(home.url).origin;
  if(normalizeStoreDomain(origin)!==normalizeStoreDomain(input))throw new Error('Invalid public store identity');
  const detections=detectPublicTechnology([home]);if(!detections.some(d=>d.kind==='platform'))throw new Error('Shopify public evidence missing');
  const currencies=[...new Set(detections.filter(d=>d.kind==='currency').map(d=>d.value))];
  let meta:Evidence|undefined;try{meta=await reader.read(`${origin}/meta.json`);}catch{/* Optional endpoint absence is recorded; no currency invented. */}
  if(meta)detections.push(...detectPublicTechnology([meta]));
  let data:Awaited<ReturnType<typeof publicProductPages>>;let collectionFallback=false;
  try{data=await publicProductPages(reader,origin,this.maxPages);}catch(error){
   // A www homepage redirect does not imply that the bare-domain public API moved.
   // Try the explicitly requested equivalent origin only after 404/410, never after access denial.
   if(!(error instanceof PublicFetchError)||error.blocked||![404,410].includes(error.status??0))throw error;
   const requestedOrigin=new URL(input).origin;
   if(requestedOrigin!==origin&&normalizeStoreDomain(requestedOrigin)===normalizeStoreDomain(origin)){
    origin=requestedOrigin;
    try{data=await publicProductPages(reader,origin,this.maxPages);}catch(requestedError){
     if(!(requestedError instanceof PublicFetchError)||requestedError.blocked||![404,410].includes(requestedError.status??0))throw requestedError;
     data=await publicProductPages(reader,origin,this.maxPages,'/collections/all/products.json');collectionFallback=true;
    }
   }else{data=await publicProductPages(reader,origin,this.maxPages,'/collections/all/products.json');collectionFallback=true;}
  }
  if(origin!==new URL(home.url).origin){try{meta=await reader.read(`${origin}/meta.json`);detections.push(...detectPublicTechnology([meta]));}catch{/* Missing metadata never creates currency. */}}
  const allCurrencies=[...new Set([...currencies,...detections.filter(d=>d.kind==='currency').map(d=>d.value)])];const currencyResolution={status:(allCurrencies.length===1?'CURRENCY_CONFIRMED':allCurrencies.length?'CURRENCY_CONFLICT':'CURRENCY_UNAVAILABLE') as import('./types').CurrencyStatus,values:allCurrencies,evidenceIds:[...new Set([home.id,...(meta?[meta.id]:[]),...detections.filter(d=>d.kind==='currency').map(d=>d.evidence.evidenceId)])]};
  const products=data.sources.flatMap(e=>parsePublicProducts(e.body,origin,e.id,allCurrencies.length===1?allCurrencies[0]:null).map(p=>({...p,currencyStatus:currencyResolution.status})));
  let denied=false;let collectionsComplete=false;
  try{const collections=await publicCollectionPages(reader,origin);collectionsComplete=collections.exhausted;for(const c of collections.rows.slice(0,20)){try{const e=await reader.read(`${origin}/collections/${encodeURIComponent(c.handle)}/products.json?limit=250`);const members=productsDocument.parse(JSON.parse(e.body)).products;for(const p of products)if(members.some(m=>`gid://shopify/Product/${m.id}`===p.id))p.collections.push({...c,id:`gid://shopify/Collection/${c.id}`,evidenceId:e.id});}catch(e){if(e instanceof PublicFetchError&&e.blocked)denied=true;collectionsComplete=false;}}if(collections.rows.length>20)collectionsComplete=false;}catch(e){if(e instanceof PublicFetchError&&e.blocked)denied=true;}
  let denominator:Awaited<ReturnType<typeof sitemapCatalog>>|null=null;try{denominator=await sitemapCatalog(reader,origin);}catch(e){if(e instanceof PublicFetchError&&e.blocked)denied=true;}
  const coverage=measureCompleteness(products.map(p=>p.url!),denominator);const complete=!collectionFallback&&data.exhausted&&coverage.flag==='COMPLETE'&&!denied;
  const evidence=reader.allEvidence().filter(e=>!before.has(e.id)||e.id===home.id||data.sources.some(s=>s.id===e.id)||coverage.evidenceIds.includes(e.id));
  // Include any cached artifacts referenced by optional collections/meta and policies.
  const ids=new Set([home.id,...products.flatMap(p=>[p.evidenceId,...p.collections.map(c=>c.evidenceId!)]),...detections.map(d=>d.evidence.evidenceId),...coverage.evidenceIds,...reader.access.evidence().map(e=>e.id)]);for(const e of reader.allEvidence())if(ids.has(e.id)&&!evidence.some(x=>x.id===e.id))evidence.push(e);
  return freshEvidenceReferences({currencyResolution,domain:normalizeStoreDomain(origin),name:/<title[^>]*>([^<]+)<\/title>/i.exec(home.body)?.[1]??normalizeStoreDomain(origin),url:origin,provider:'shopify-public-json',observedAt:new Date().toISOString(),complete,completeness:denied?'BLOCKED':complete?'COMPLETE':collectionFallback||!data.exhausted||coverage.flag==='PARTIAL'?'PARTIAL':'UNKNOWN',products,evidence,pageHash:createHash('sha256').update(publicVisibleText(home.body)).digest('hex'),homeEvidenceId:home.id,storeEvidenceId:data.sources[0]?.id??home.id,detections,coverage,technology:detections.filter(d=>['platform','theme','app','pixel'].includes(d.kind)).map(d=>({name:d.value,evidenceId:d.evidence.evidenceId})),providerAttempts:[{provider:'shopify-public-json',outcome:complete?'COMPLETE':'INCOMPLETE',reason:collectionFallback?'COLLECTION_ALL_FALLBACK_PARTIAL':collectionsComplete?undefined:'Collection membership bounded/unavailable',evidenceIds:evidence.map(e=>e.id)}]});
 }
}
