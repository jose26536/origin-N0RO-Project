import type {PrismaClient} from '@prisma/client';
import {createHash} from 'node:crypto';
import {normalizeStoreDomain} from '../../commerce/identity';
import {assertAcquirable} from '../../owned-network/sources';
import {OWNED_UA} from '../../owned-network/util';
import type {CompanySource} from './pipeline';

// On-demand CC0 Wikidata decision makers for one audited company. Exact official-website (P856) join only:
// no name search, no bulk people dump, no email discovery. Person records keep only the English label.
type FetchLike=(url:string,init?:RequestInit)=>Promise<Response>;
type Statement={rank?:string;mainsnak?:{datavalue?:{value?:unknown}};qualifiers?:Record<string,unknown[]>};
type Entity={labels?:{en?:{value?:string}};claims?:Record<string,Statement[]>};
export type WikidataEvidence={id:string;url:string;retrievedAt:string;contentHash:string};
export type WikidataPerson={qid:string;personId:string;name:string;role:'CEO'|'Founder';rawBody:string;evidenceIds:string[]};
export type WikidataPeoplePlan={status:'FOUND'|'NOT_FOUND'|'AMBIGUOUS'|'WEBSITE_MISMATCH'|'NO_CURRENT_DECISION_MAKERS';domain:string;wikidataId:string|null;organization:{rawBody:string;contentHash:string;url:string;retrievedAt:string}|null;people:WikidataPerson[];skipped:{qid:string;reason:string}[];evidence:WikidataEvidence[];companyLinkEvidenceIds:string[]};
export type WikidataPeopleResult=Omit<WikidataPeoplePlan,'status'|'organization'|'people'>&{status:WikidataPeoplePlan['status']|'BLOCKED';reason:string;companyId:string;written:boolean;people:{personId:string;qid:string;name:string;role:string}[]};

const API='https://www.wikidata.org/w/api.php',SPARQL='https://query.wikidata.org/sparql';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const current=(s:Statement)=>s.rank!=='deprecated'&&!s.qualifiers?.P582?.length;
const itemIds=(e:Entity|undefined,prop:string)=>(e?.claims?.[prop]??[]).filter(current).map(s=>(s.mainsnak?.datavalue?.value as {id?:string}|undefined)?.id).filter((id):id is string=>!!id&&/^Q\d+$/.test(id));

async function get(fetchImpl:FetchLike,url:string,accept='application/json'){
 const res=await fetchImpl(url,{headers:{accept,'user-agent':OWNED_UA},signal:AbortSignal.timeout(20_000)});
 if(!res.ok)throw Error(`wikidata_http_${res.status}`);
 const body=await res.text(),retrievedAt=new Date().toISOString();
 return {body,retrievedAt,contentHash:sha(body),url};
}
const entities=(body:string)=>(JSON.parse(body) as {entities?:Record<string,Entity>}).entities??{};

export async function planWikidataPeople(domainInput:string,opts:{fetchImpl?:FetchLike;maxPeople?:number}={}):Promise<WikidataPeoplePlan>{
 assertAcquirable('wikidata','entity_id');
 const fetchImpl=opts.fetchImpl??fetch,domain=normalizeStoreDomain(domainInput),maxPeople=Math.min(5,Math.max(1,opts.maxPeople??3));
 const evidence:WikidataEvidence[]=[],skipped:{qid:string;reason:string}[]=[];
 const record=(kind:string,r:{url:string;retrievedAt:string;contentHash:string})=>{const id=`wikidata:${kind}:${r.contentHash}`;evidence.push({id,url:r.url,retrievedAt:r.retrievedAt,contentHash:r.contentHash});return id;};
 const sites=['','www.'].flatMap(h=>['https','http'].flatMap(s=>['','/'].map(t=>`<${s}://${h}${domain}${t}>`)));
 const query=`SELECT DISTINCT ?item WHERE { VALUES ?site { ${sites.join(' ')} } ?item p:P856 ?st . ?st ps:P856 ?site . FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank } }`;
 const lookup=await get(fetchImpl,`${SPARQL}?format=json&query=${encodeURIComponent(query)}`,'application/sparql-results+json');
 const lookupId=record('website-lookup',lookup);
 const qids=[...new Set(((JSON.parse(lookup.body) as {results?:{bindings?:{item?:{value?:string}}[]}}).results?.bindings??[]).map(b=>/\/entity\/(Q\d+)$/.exec(b.item?.value??'')?.[1]).filter((q):q is string=>!!q))];
 const empty={domain,organization:null,people:[],skipped,evidence,companyLinkEvidenceIds:[lookupId]};
 if(qids.length!==1)return {...empty,status:qids.length?'AMBIGUOUS':'NOT_FOUND',wikidataId:null};
 const wikidataId=qids[0];
 const org=await get(fetchImpl,`${API}?action=wbgetentities&ids=${wikidataId}&props=labels%7Cclaims&languages=en&format=json`);
 const orgId=record('entity',org),organization=entities(org.body)[wikidataId];
 const websites=(organization?.claims?.P856??[]).filter(s=>s.rank!=='deprecated').map(s=>s.mainsnak?.datavalue?.value).filter((v):v is string=>typeof v==='string');
 const matches=websites.some(w=>{try{return normalizeStoreDomain(w)===domain;}catch{return false;}});
 const base={...empty,wikidataId,organization:{rawBody:org.body,contentHash:org.contentHash,url:org.url,retrievedAt:org.retrievedAt},companyLinkEvidenceIds:[orgId,lookupId]};
 if(!organization||!matches||itemIds(organization,'P31').includes('Q5'))return {...base,status:'WEBSITE_MISMATCH',organization:null};
 const ceos=itemIds(organization,'P169'),candidates=[...new Set([...ceos,...itemIds(organization,'P112')])].slice(0,maxPeople);
 if(!candidates.length)return {...base,status:'NO_CURRENT_DECISION_MAKERS'};
 const check=await get(fetchImpl,`${API}?action=wbgetentities&ids=${candidates.join('%7C')}&props=claims&format=json`);
 const checkId=record('person-check',check),checked=entities(check.body),people:WikidataPerson[]=[];
 for(const qid of candidates){
  const e=checked[qid];
  if(!e)skipped.push({qid,reason:'entity_missing'});
  else if(!itemIds(e,'P31').includes('Q5'))skipped.push({qid,reason:'not_a_human'});
  else if(e.claims?.P570?.some(s=>s.rank!=='deprecated'))skipped.push({qid,reason:'deceased'});
  else{
   const labels=await get(fetchImpl,`${API}?action=wbgetentities&ids=${qid}&props=labels&languages=en&format=json`);
   const name=entities(labels.body)[qid]?.labels?.en?.value?.trim();
   if(!name){skipped.push({qid,reason:'no_english_label'});continue;}
   people.push({qid,personId:`person:wikidata:${qid}`,name,role:ceos.includes(qid)?'CEO':'Founder',rawBody:labels.body,evidenceIds:[record('person',labels),checkId]});
  }
 }
 return {...base,status:people.length?'FOUND':'NO_CURRENT_DECISION_MAKERS',people};
}

export async function ingestWikidataPeople(db:PrismaClient,source:CompanySource,accountId:string,companyId:string,opts:{fetchImpl?:FetchLike;maxPeople?:number;write:boolean}):Promise<WikidataPeopleResult>{
 const blocked=(reason:string,domain=''):WikidataPeopleResult=>({status:'BLOCKED',reason,companyId,domain,wikidataId:null,people:[],skipped:[],evidence:[],companyLinkEvidenceIds:[],written:false});
 const context=await source.load(accountId,companyId);
 if(!context||context.accountId!==accountId)return blocked('company_not_found');
 if(!context.identityAuditValid)return blocked('company_identity_not_audited',context.domain);
 const company=await db.noroDataEntity.findUnique({where:{id:companyId}});
 if(!company||company.type!=='company'||company.storagePolicy!=='reusable_attributed'||JSON.parse(company.attributes).accountId)return blocked('company_entity_unavailable',context.domain);
 const plan=await planWikidataPeople(context.domain,opts);
 const summary={...plan,companyId,reason:plan.status.toLowerCase(),people:plan.people.map(p=>({personId:p.personId,qid:p.qid,name:p.name,role:p.role}))};
 if(!opts.write||!plan.organization)return {...summary,written:false};
 const org=plan.organization,skipped=[...plan.skipped],stored:typeof summary.people=[];
 await db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wikidata-people'),hashtext(${companyId}))`;
  const fresh=await tx.noroDataEntity.findUnique({where:{id:companyId}});
  if(!fresh||fresh.type!=='company'||fresh.storagePolicy!=='reusable_attributed')throw Error('company_entity_unavailable');
  const attributes={...JSON.parse(fresh.attributes),wikidataId:plan.wikidataId,wikidataRawBody:org.rawBody,wikidataRawHash:org.contentHash,wikidataSourceUrl:org.url,wikidataRetrievedAt:org.retrievedAt,wikidataEvidence:plan.evidence.filter(e=>plan.companyLinkEvidenceIds.includes(e.id)),wikidataAttribution:'Wikidata, CC0'};
  if(attributes.accountId)throw Error('company_entity_unavailable');
  await tx.noroDataEntity.update({where:{id:companyId},data:{attributes:JSON.stringify(attributes)}});
  for(const p of plan.people){
   const prior=await tx.noroDataEntity.findUnique({where:{id:p.personId}});
   let priorAttributes:Record<string,unknown>={};try{priorAttributes=prior?JSON.parse(prior.attributes):{};}catch{}
   if(prior&&(prior.type!=='person'||prior.storagePolicy!=='reusable_attributed'||priorAttributes.accountId||priorAttributes.companyId!==companyId)){skipped.push({qid:p.qid,reason:'person_linked_to_other_record'});continue;}
   const label=plan.evidence.find(e=>e.id===p.evidenceIds[0])!;
   const personAttributes={companyId,externalId:p.qid,guessed:false,roleCategory:p.role,sourceReference:`https://www.wikidata.org/wiki/${p.qid}`,rawBody:p.rawBody,provenance:{contentHash:label.contentHash,observedAt:label.retrievedAt,sourceUrl:label.url,license:'CC0',attribution:'Wikidata, CC0'},evidenceIds:p.evidenceIds,companyLinkEvidenceIds:plan.companyLinkEvidenceIds,evidence:plan.evidence.filter(e=>p.evidenceIds.includes(e.id))};
   await tx.noroDataEntity.upsert({where:{id:p.personId},create:{id:p.personId,canonicalKey:p.personId,type:'person',displayName:p.name,source:'wikidata',storagePolicy:'reusable_attributed',attributes:JSON.stringify(personAttributes)},update:{displayName:p.name,attributes:JSON.stringify(personAttributes)}});
   stored.push({personId:p.personId,qid:p.qid,name:p.name,role:p.role});
  }
 });
 return {...summary,people:stored,skipped,written:true};
}
