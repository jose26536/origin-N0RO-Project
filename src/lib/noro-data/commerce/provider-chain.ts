import { ShopifyProvider } from './shopify';
import { PublicJsonProvider } from './public-json';
import { detectPublicTechnology } from './detectors';
import { measureCompleteness, sitemapCatalog } from './coverage-measurements';
import { PublicReader } from './public-fetch';
import type { Catalog, CommerceProvider } from './types';
import { attachCatalogIdentity } from './catalog-identity';
export class ShopifyProviderChain implements CommerceProvider {
 constructor(private storefront:CommerceProvider=new ShopifyProvider(),private fallback:CommerceProvider=new PublicJsonProvider(),private reader?:PublicReader){}
 async crawl(url:string,refresh=false):Promise<Catalog>{return attachCatalogIdentity(url,await this.collect(url,refresh));}
 private async collect(url:string,refresh=false):Promise<Catalog>{
  const reader=this.reader??new PublicReader();let first:Catalog|undefined;let failure='Storefront incomplete';
  try{first=await this.storefront.crawl(url,refresh);if(first.complete){const home=first.evidence.find(e=>e.id===first!.homeEvidenceId);first.detections=detectPublicTechnology(home?[home]:[]);let denominator=null;try{denominator=await sitemapCatalog(reader,new URL(first.url).origin);}catch{/* UNKNOWN denominator; never guess. */}first.coverage=measureCompleteness(first.products.map(p=>p.url??''),denominator);first.evidence.push(...reader.allEvidence().filter(e=>!first!.evidence.some(x=>x.id===e.id)));if(!first.products.length){first.complete=false;first.completeness='UNKNOWN';failure='Empty public catalog does not prove removal';}else if(first.coverage.flag==='PARTIAL'){first.complete=false;first.completeness='PARTIAL';}else return first;}}
  catch(e){failure=e instanceof Error?e.message:'Storefront unavailable';}
  try{const result=await this.fallback.crawl(url,refresh);result.providerAttempts=[{provider:'shopify-storefront-public',outcome:first?'INCOMPLETE':'FAILURE',reason:failure,evidenceIds:first?.evidence.map(e=>e.id)??[]},...(result.providerAttempts??[])];if(first)result.evidence.push(...first.evidence.filter(e=>!result.evidence.some(x=>x.id===e.id)));return result;}
  catch(e){if(first){first.complete=false;first.completeness=first.products.length?'PARTIAL':'UNKNOWN';first.providerAttempts=[{provider:'shopify-public-json',outcome:'FAILURE',reason:e instanceof Error?e.message:'Fallback unavailable',evidenceIds:[]}];return first;}throw e;}
 }
}
