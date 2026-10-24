import type {Evidence} from '../types';
import {normalizeStoreDomain,commerceId} from '../identity';
export type LegalFact={field:'legalName'|'operatingName'|'registrationNumber'|'taxIdentifier'|'country'|'address'|'copyrightHolder';value:string;sourceUrl:string;retrievedAt:string;evidenceId:string;method:string;confidence:number};
const decode=(s:string)=>s.replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;/g,' ').trim();
const key=(s:string)=>decode(s).toLowerCase().replace(/\s+/g,' ').replace(/[.,]/g,'').trim();
export function extractLegalFacts(e:Evidence):LegalFact[]{
 const out:LegalFact[]=[];const add=(field:LegalFact['field'],value:unknown,method:string,confidence:number)=>{if(typeof value==='string'&&value.trim().length>1&&value.length<240)out.push({field,value:decode(value),sourceUrl:e.url,retrievedAt:e.fetchedAt,evidenceId:e.id,method,confidence});};
 const walk=(x:unknown)=>{if(!x||typeof x!=='object')return;if(Array.isArray(x)){x.forEach(walk);return;}const o=x as Record<string,unknown>;const types=Array.isArray(o['@type'])?o['@type']:[o['@type']];if(types.some(t=>['Organization','Corporation','OnlineStore','Store'].includes(String(t)))){add('legalName',o.legalName,'JSONLD_EXPLICIT_LEGAL_NAME',.95);add('operatingName',o.name,'JSONLD_ORGANIZATION_NAME',.8);add('taxIdentifier',o.taxID??o.vatID,'JSONLD_TAX_IDENTIFIER',.9);const a=o.address as Record<string,unknown>|undefined;if(a&&typeof a==='object'){add('country',a.addressCountry,'JSONLD_ADDRESS_COUNTRY',.9);if(typeof a.streetAddress==='string')add('address',[a.streetAddress,a.addressLocality,a.postalCode].filter(v=>typeof v==='string').join(', '),'JSONLD_PUBLIC_BUSINESS_ADDRESS',.85);}}Object.values(o).forEach(v=>{if(v&&typeof v==='object')walk(v);});};
 for(const m of e.body.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))try{walk(JSON.parse(m[1]));}catch{/* malformed metadata is not proof */}
 const text=decode(e.body.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' '));
 // Explicit business/operator declarations only. Copyright/brand names cannot resolve a company.
 const suffix='(?:Inc\\.?|Incorporated|LLC|L\\.L\\.C\\.|Ltd\\.?|Limited|GmbH|SAS|SARL|Pty Ltd|B\\.V\\.)';
 const re=new RegExp('(?:operated by|owned and operated by|website is operated by|contracting (?:entity|party)(?: is)?|legal (?:name|entity)(?: is)?)[ :]+([A-Z][A-Za-z0-9&’\'., -]{1,100}? '+suffix+')(?=[ ,.;]|$)','gi');
 for(const m of text.matchAll(re))add('legalName',m[1],'EXPLICIT_OPERATOR_DECLARATION',.95);
 for(const m of text.matchAll(/(?:company|registration)\s*(?:number|no\.?|#)\s*[: ]\s*([A-Z0-9][A-Z0-9 -]{3,20})/gi))add('registrationNumber',m[1].trim(),'EXPLICIT_REGISTRATION_NUMBER',.85);
 for(const m of text.matchAll(/(?:VAT|tax identification)\s*(?:number|no\.?|ID)?\s*[: ]\s*([A-Z]{2}[A-Z0-9]{5,20})/gi))add('taxIdentifier',m[1],'EXPLICIT_TAX_IDENTIFIER',.9);
 return [...new Map(out.map(f=>[[f.field,key(f.value),f.evidenceId].join('|'),f])).values()];
}
export function legalPageUrls(html:string,origin:string){const urls:string[]=[];for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)){try{const u=new URL(decode(m[1]),origin);if(normalizeStoreDomain(u.hostname)!==normalizeStoreDomain(new URL(origin).hostname))continue;if(/terms|privacy|legal|imprint|about|contact|refund|shipping/i.test(u.pathname)){u.hash='';u.search='';urls.push(u.href);}}catch{}}
 return [...new Set(urls)].sort((a,b)=>Number(!/terms|legal|imprint|privacy/i.test(new URL(a).pathname))-Number(!/terms|legal|imprint|privacy/i.test(new URL(b).pathname))||a.localeCompare(b)).slice(0,6);
}
export function resolveLegalIdentity(domain:string,facts:LegalFact[]){
 const names=new Map<string,LegalFact[]>();for(const f of facts.filter(f=>f.field==='legalName'&&f.confidence>=.9)){try{if(normalizeStoreDomain(new URL(f.sourceUrl).hostname)!==normalizeStoreDomain(domain))continue;}catch{continue;}const k=key(f.value);names.set(k,[...(names.get(k)??[]),f]);}
 const proven=[...names.values()].filter(fs=>new Set(fs.map(f=>f.sourceUrl)).size>=2);
 if(proven.length>1)return {status:'AMBIGUOUS' as const,companyId:null,legalName:null,method:'CONFLICTING_OFFICIAL_OPERATOR_DECLARATIONS',confidence:0,evidenceIds:[...new Set(proven.flat().map(f=>f.evidenceId))],candidates:[...names.values()].map(fs=>fs[0].value)};
 if(proven.length!==1)return {status:'UNRESOLVED' as const,companyId:null,legalName:null,method:'INSUFFICIENT_CORROBORATION',confidence:0,evidenceIds:[...new Set(facts.map(f=>f.evidenceId))],candidates:[...names.values()].map(fs=>fs[0].value)};
 const fs=proven[0],legalName=fs[0].value;
 // Domain + exact legal name avoids unsafe cross-domain/name-only company merges.
 return {status:'RESOLVED' as const,companyId:'company:commerce-legal:'+commerceId(normalizeStoreDomain(domain),key(legalName)),legalName,method:'CORROBORATED_OFFICIAL_OPERATOR_IDENTITY',confidence:.9,evidenceIds:[...new Set(fs.map(f=>f.evidenceId))],candidates:[legalName]};
}
