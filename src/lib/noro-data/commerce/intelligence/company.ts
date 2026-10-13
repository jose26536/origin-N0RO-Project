import {normalizeStoreDomain} from '../identity';
import {compareRecords,shouldAutoMerge} from '../../owned-network/resolve';
import type {SourceRecord} from '../../owned-network/types';
export type GraphEntity={id:string;type:string;displayName:string;attributes:string;storagePolicy:string};
export type VerifiedCompanyLink={fromId:string;toId:string;kind:string;canonical:boolean;method:string;evidence:string};
export function resolveCompany(domainId:string|null,domain:string,entities:GraphEntity[],links:VerifiedCompanyLink[]=[]){
 const attrs=(e:GraphEntity)=>{try{return JSON.parse(e.attributes);}catch{return {};}};
 const d=entities.find(e=>e.id===domainId&&e.type==='domain'&&e.storagePolicy==='reusable_attributed'&&!attrs(e).accountId);
 let domainResolved=false;try{domainResolved=!!d&&normalizeStoreDomain(attrs(d).domain)===normalizeStoreDomain(domain);}catch{}
 if(!domainResolved)return {domainId:null,companyId:null,status:'UNRESOLVED',ambiguous:0,rejected:0};
 const verified=links.filter(l=>l.fromId===d!.id&&l.kind==='RESOLVES_TO'&&l.canonical&&['commerce-corroborated-legal-v1','commerce-registry-legal-v1'].includes(l.method)).filter(l=>{try{const e=JSON.parse(l.evidence);if(e.status!=='RESOLVED'||!Array.isArray(e.sources))return false;const official=e.sources.filter((s:{url?:string;contentHash?:string})=>{try{return !!s.url&&!!s.contentHash&&normalizeStoreDomain(new URL(s.url).hostname)===normalizeStoreDomain(domain);}catch{return false;}});if(l.method==='commerce-registry-legal-v1')return e.registryVerified===true&&official.length>=1&&e.sources.some((s:{url:string;contentHash?:string})=>new URL(s.url).hostname==='api.gleif.org'&&s.contentHash)&&e.exactLegalName&&e.exactRegistrationNumber&&e.exactCountry;return e.registryVerified===false&&new Set(official.map((s:{url:string})=>s.url)).size>=2&&new Set(official.map((s:{contentHash:string})=>s.contentHash)).size>=2;}catch{return false;}}).map(l=>entities.find(e=>e.id===l.toId&&e.type==='company'&&e.storagePolicy==='reusable_attributed'&&!attrs(e).accountId)).filter((e):e is GraphEntity=>!!e);
 if(verified.length)return {domainId:d!.id,companyId:verified.length===1?verified[0].id:null,status:verified.length===1?'RESOLVED':'AMBIGUOUS',ambiguous:verified.length>1?1:0,rejected:0};
 const source:SourceRecord={sourceId:'commerce-existing-domain',externalId:d!.id,name:'',domain:normalizeStoreDomain(domain),identifiers:{},observedAt:'',raw:{},costUsd:0,contentHash:''};
 let rejected=0;const matches=entities.filter(e=>e.type==='company').filter(e=>{try{const candidate=normalizeStoreDomain(attrs(e).domain);if(candidate!==source.domain)return false;if(e.storagePolicy!=='reusable_attributed'||attrs(e).accountId||attrs(e).identityVerification==='CORROBORATED_WEBSITE_OPERATOR'){rejected++;return false;}const accepted=shouldAutoMerge(compareRecords(source,{...source,externalId:e.id,domain:candidate,name:e.displayName}));if(!accepted)rejected++;return accepted;}catch{return false;}});
 return {domainId:d!.id,companyId:matches.length===1?matches[0].id:null,status:matches.length===1?'RESOLVED':matches.length>1?'AMBIGUOUS':'UNRESOLVED',ambiguous:matches.length>1?1:0,rejected};
}
