import type {PrismaClient} from '@prisma/client';
import {createHash} from 'node:crypto';
import type {Evidence} from '../types';
import {commerceId,normalizeStoreDomain} from '../identity';
import {resolveLegalIdentity,extractLegalFacts,type LegalFact} from './legal-identity';
// Public identity stays in the existing graph; account-specific interests/evidence remain isolated.
export async function persistCompanyResolution(db:PrismaClient,accountId:string,storeId:string,facts:LegalFact[],evidence:Evidence[],at=new Date(),factExtractor:typeof extractLegalFacts=extractLegalFacts){
 const store=await db.noroDataCommerceStore.findFirst({where:{id:storeId,accountId},select:{id:true,domain:true,canonicalDomain:true,domainEntityId:true,name:true}});if(!store)throw Error('Store ownership mismatch');
 const domain=store.canonicalDomain??store.domain;let resolution=resolveLegalIdentity(domain,facts);const idMap=new Map(evidence.map(e=>[e.id,commerceId(accountId,storeId,'legal-evidence',e.id)]));
 if(evidence.some(e=>createHash('sha256').update(e.body).digest('hex')!==e.sha256||!Number.isFinite(Date.parse(e.fetchedAt))))throw Error('Broken legal evidence hash/time');
 if(facts.some(f=>!idMap.has(f.evidenceId)||!factExtractor(evidence.find(e=>e.id===f.evidenceId)!).some(x=>JSON.stringify(x)===JSON.stringify(f))))throw Error('Broken legal evidence');
 if(resolution.status==='RESOLVED'&&new Set(evidence.filter(e=>resolution.evidenceIds.includes(e.id)).map(e=>e.sha256)).size<2)resolution={...resolution,status:'UNRESOLVED',companyId:null,legalName:null,confidence:0,method:'MIRRORED_CONTENT_IS_NOT_CORROBORATION'};
 for(const e of evidence)await db.noroDataCommerceDiscoveryEvidence.createMany({data:[{id:idMap.get(e.id)!,accountId,storeId,sourceUrl:e.url,fetchedAt:new Date(e.fetchedAt),contentHash:e.sha256,contentType:e.contentType,body:e.body,method:'commerce-official-legal-v1'}],skipDuplicates:true});
 const sources=evidence.filter(e=>resolution.evidenceIds.includes(e.id)).map(e=>({url:e.url,retrievedAt:e.fetchedAt,contentHash:e.sha256}));
 if(resolution.status==='RESOLVED'&&store.domainEntityId){
  const publicDomain=await db.noroDataEntity.findUnique({where:{id:store.domainEntityId}});let valid=false;try{const a=JSON.parse(publicDomain?.attributes??'{}');valid=publicDomain?.type==='domain'&&publicDomain.storagePolicy==='reusable_attributed'&&!a.accountId&&normalizeStoreDomain(a.domain)===normalizeStoreDomain(domain);}catch{}
  if(!valid)throw Error('Unproven public domain link');
  await db.$transaction(async tx=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('commerce-legal-company'),hashtext(${resolution.companyId!}))`;
   const prior=await tx.noroDataEntity.findUnique({where:{id:resolution.companyId!}});if(prior&&(prior.type!=='company'||prior.storagePolicy!=='reusable_attributed'||JSON.parse(prior.attributes).accountId))throw Error('Private/conflicting company identity');
   await tx.noroDataEntity.upsert({where:{id:resolution.companyId!},create:{id:resolution.companyId!,canonicalKey:resolution.companyId!,type:'company',displayName:resolution.legalName!,source:'commerce-official-legal-v1',storagePolicy:'reusable_attributed',attributes:JSON.stringify({domain,legalName:resolution.legalName,identityVerification:'CORROBORATED_WEBSITE_OPERATOR',registryVerified:false,sourceUrls:sources.map(s=>s.url)})},update:{}});
   await tx.noroDataRelationship.upsert({where:{fromId_toId_kind:{fromId:store.domainEntityId!,toId:resolution.companyId!,kind:'RESOLVES_TO'}},create:{id:commerceId(store.domainEntityId!,resolution.companyId!,'RESOLVES_TO'),fromId:store.domainEntityId!,toId:resolution.companyId!,kind:'RESOLVES_TO',confidence:resolution.confidence,method:'commerce-corroborated-legal-v1',reason:'Exact explicit operator name corroborated on two official URLs; no registry verification claim',canonical:true,evidence:JSON.stringify({status:'RESOLVED',registryVerified:false,sources})},update:{}});
  },{timeout:10000});
 }else if(resolution.status==='RESOLVED'){resolution={...resolution,status:'UNRESOLVED',companyId:null,legalName:null,method:'MISSING_DOMAIN_ENTITY',confidence:0};}
 const payload={...resolution,storeId,domainId:store.domainEntityId,domain,operatingName:store.name,registryVerified:false,jurisdiction:null,registrationNumber:null,resolvedAt:resolution.status==='RESOLVED'?at.toISOString():null,facts:facts.map(f=>({...f,evidenceId:idMap.get(f.evidenceId)!})),evidenceIds:resolution.evidenceIds.map(id=>idMap.get(id)!),sources,limitations:['Website operator identity is not registry verification.','No name-only cross-domain company merging.','Country/industry/registry identifier remain unverified unless independently proven.']};
 await db.noroDataCommerceAssessment.createMany({data:[{id:commerceId(accountId,storeId,'company-resolution',at.toISOString()),accountId,storeId,kind:'COMPANY_RESOLUTION',observedAt:at,payload:JSON.parse(JSON.stringify(payload)),evidenceIds:payload.evidenceIds}],skipDuplicates:true});return payload;
}
