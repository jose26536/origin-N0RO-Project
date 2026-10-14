import type { CatalogCoverage, Evidence } from './types';
import { PublicReader, PublicFetchError } from './public-fetch';
export const productKey=(input:string)=>{try{const u=new URL(input);const handle=/\/products\/([^/]+)\/?$/.exec(u.pathname)?.[1];return handle?decodeURIComponent(handle):null;}catch{return null;}};
const locs=(body:string)=>[...body.matchAll(/<loc\b[^>]*>\s*([^<]+?)\s*<\/loc>/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&quot;/g,'"'));
export async function sitemapCatalog(reader:PublicReader,origin:string,maxFiles=30){
 const queue=[`${origin}/sitemap.xml`];const seen=new Set<string>();const urls=new Set<string>();const evidenceIds:string[]=[];let complete=true;
 while(queue.length){if(seen.size>=maxFiles){complete=false;break;}const url=queue.shift()!;if(seen.has(url))continue;seen.add(url);
  const e=await reader.read(url);evidenceIds.push(e.id);if(/<!DOCTYPE|<!ENTITY/i.test(e.body)||!/<(?:sitemapindex|urlset)\b/i.test(e.body))throw new Error('Invalid sitemap XML');
  if(/<sitemapindex\b/i.test(e.body)){for(const link of locs(e.body)){const target=new URL(link);if(target.hostname.replace(/^www\./,'')!==new URL(origin).hostname.replace(/^www\./,''))throw new Error('Cross-store sitemap rejected');if(/sitemap_products|products.*\.xml/i.test(target.pathname))queue.push(link);}}
  else for(const link of locs(e.body)){if(new URL(link).hostname.replace(/^www\./,'')!==new URL(origin).hostname.replace(/^www\./,''))continue;const key=productKey(link);if(key)urls.add(key);}
 }
 return{urls:[...urls],complete:complete&&urls.size>0,evidenceIds,method:'PUBLIC_PRODUCT_SITEMAP_UNIQUE_HANDLES'};
}
export function measureCompleteness(observed:string[],denominator:{urls:string[];complete:boolean;evidenceIds:string[];method:string}|null):CatalogCoverage{
 const keys=new Set(observed.map(productKey).filter((s):s is string=>!!s));
 if(!denominator?.complete||!denominator.urls.length||keys.size!==new Set(observed).size)return{observedProductCount:keys.size,totalCatalogCount:null,ratio:null,flag:'UNKNOWN',denominatorMethod:denominator?.method??'UNAVAILABLE',evidenceIds:denominator?.evidenceIds??[],reason:'Independent comparable denominator unavailable'};
 const total=new Set(denominator.urls);const ratio=keys.size/total.size;const matching=[...keys].every(k=>total.has(k));
 return{observedProductCount:keys.size,totalCatalogCount:total.size,ratio,flag:matching&&ratio===1?'COMPLETE':matching&&ratio<1?'PARTIAL':'UNKNOWN',denominatorMethod:denominator.method,evidenceIds:denominator.evidenceIds,reason:matching?undefined:'Product URL sets differ; ratio alone is not completeness proof'};
}
export type RankCapture={ids:string[];evidenceId:string;sort:string|null;sampleComplete:boolean};
export function compareCollectionOrder(first:RankCapture,second:RankCapture,title:RankCapture,best:RankCapture){
 const stable=JSON.stringify(first.ids)===JSON.stringify(second.ids);const distinctFromTitle=JSON.stringify(first.ids)!==JSON.stringify(title.ids);const bestDiffers=JSON.stringify(first.ids)!==JSON.stringify(best.ids);
 const explicitManual=first.sort==='manual';const confirmed=stable&&first.ids.length>1&&explicitManual;
 return{status:confirmed?'CONFIRMED':'UNKNOWN',label:confirmed?'merchant sort rank':'observed public order only',stable,distinctFromTitle,bestDiffers,explicitSort:first.sort,scope:'first public page only',ranks:first.ids.map((id,i)=>({productId:id,rank:i+1})),evidenceIds:[first.evidenceId,second.evidenceId,title.evidenceId,best.evidenceId],salesData:false};
}
export async function collectionOrder(reader:PublicReader,origin:string,handle:string){
 const base=`${origin}/collections/${encodeURIComponent(handle)}`;const probes:Record<string,{status:string;reason?:string;evidenceId?:string}>={};
 const attempt=async<T>(name:string,work:()=>Promise<T>):Promise<T|undefined>=>{try{const value=await work();probes[name]={status:'SUCCESS'};return value;}catch(e){probes[name]={status:e instanceof PublicFetchError&&e.blocked?'BLOCKED':'FAILURE',reason:e instanceof Error?e.message:'Unknown failure'};return undefined;}};
 const html=await attempt('collection_html',()=>reader.read(base));const sort=html?/["']?default_sort_by["']?\s*[:=]\s*["']([\w-]+)["']/.exec(html.body)?.[1]??null:null;if(html)probes.collection_html.evidenceId=html.id;
 const get=async(name:string,query:string,refresh=false)=>attempt(name,async():Promise<RankCapture>=>{const e=await reader.read(`${base}/products.json?limit=250${query}`,{},refresh);const data=JSON.parse(e.body);if(!Array.isArray(data.products)||data.products.some((p:unknown)=>!p||typeof p!=='object'||!('id'in p)))throw new Error('Invalid collection products');const capture={ids:data.products.map((p:{id:string|number})=>String(p.id)),evidenceId:e.id,sort,sampleComplete:data.products.length<250};return capture;});
 const first=await get('default_first','');const second=await get('default_second','',true);const title=await get('title_ascending','&sort_by=title-ascending');const best=await get('best_selling','&sort_by=best-selling');
 for(const[name,capture]of [['default_first',first],['default_second',second],['title_ascending',title],['best_selling',best]]as const)if(capture)probes[name].evidenceId=capture.evidenceId;
 const comparison=first&&second&&title&&best?compareCollectionOrder(first,second,title,best):{status:'UNKNOWN',label:'observed public order only',stable:first&&second?JSON.stringify(first.ids)===JSON.stringify(second.ids):null,distinctFromTitle:null,bestDiffers:null,explicitSort:sort,scope:'first public page only',ranks:first?.ids.map((id,i)=>({productId:id,rank:i+1}))??[],salesData:false};
 return{handle,...comparison,probes,evidenceIds:[html?.id,first?.evidenceId,second?.evidenceId,title?.evidenceId,best?.evidenceId].filter((id):id is string=>!!id)};
}
export function evidenceSummary(e:Evidence){return{id:e.id,url:e.url,status:e.status,fetchedAt:e.fetchedAt,sha256:e.sha256,byteSize:e.byteSize,responseCompleteness:e.responseCompleteness};}
