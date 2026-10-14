/** Conservative shared canonical graph publication; never called without publication gates. */
import type {PrismaClient} from '@prisma/client';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
import type {Bundle,Row} from './launch-commerce-owned-transform';
import {commerceId,normalizeStoreDomain} from '../src/lib/noro-data/commerce/identity';
export type PublicGraph={entities:Row[];relationships:Row[]};
const safeUrl=(s:unknown)=>{try{const u=new URL(String(s));return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password;}catch{return false;}};
const norm=(row:Row)=>JSON.parse(JSON.stringify(row));
export function validatePublicGraph(graph:PublicGraph,bundle:Bundle){
 if(!Array.isArray(graph.entities)||!Array.isArray(graph.relationships))throw Error('Explicit canonical graph required');
 const entities=new Map(graph.entities.map(e=>[e.id,e]));if(entities.size!==graph.entities.length)throw Error('Duplicate canonical identity');
 const evidence=[...bundle.evidence,...bundle.discoveryEvidence];
 for(const e of graph.entities){
  if(!['domain','company'].includes(e.type)||e.storagePolicy!=='reusable_attributed'||e.id!==e.canonicalKey)throw Error('Unsupported/private canonical identity');
  const attrs=JSON.parse(e.attributes),allowed=e.type==='domain'?['domain','sourceUrl']:['domain','legalName','identityVerification','registryVerified','sourceUrls'];
  if(Object.keys(attrs).some(k=>!allowed.includes(k)))throw Error('Tenant/private/unapproved graph attributes');
  if(typeof attrs.domain!=='string'||!attrs.domain||attrs.domain!==attrs.domain.toLowerCase()||attrs.domain.includes('/'))throw Error('Canonical domain malformed');
  if(e.type==='domain'&&(!safeUrl(attrs.sourceUrl)||e.id!=='domain:commerce:'+commerceId(normalizeStoreDomain(attrs.domain))))throw Error('Domain stable identity or source invalid');
  if(e.type==='company'&&(attrs.registryVerified!==false||attrs.identityVerification!=='CORROBORATED_WEBSITE_OPERATOR'||!attrs.legalName||!Array.isArray(attrs.sourceUrls)||!attrs.sourceUrls.length||attrs.sourceUrls.some((u:unknown)=>!safeUrl(u))||!e.id.startsWith('company:commerce-legal:')))throw Error('Unsupported company verification upgrade');
  if(e.type==='company'&&e.id!=='company:commerce-legal:'+commerceId(normalizeStoreDomain(attrs.domain),String(attrs.legalName).toLowerCase().replace(/\s+/g,' ').replace(/[.,]/g,'').trim()))throw Error('Company stable identity mismatch');
  if(!Number.isFinite(Date.parse(e.createdAt))||!Number.isFinite(Date.parse(e.updatedAt)))throw Error('Canonical source timestamps missing');
 }
 for(const r of graph.relationships){
  if(entities.get(r.fromId)?.type!=='domain'||entities.get(r.toId)?.type!=='company'||r.kind!=='RESOLVES_TO'||r.canonical!==true||r.method!=='commerce-corroborated-legal-v1'||r.confidence!==.9||r.id!==commerceId(r.fromId,r.toId,r.kind))throw Error('Unsupported canonical relationship');
  const proof=JSON.parse(r.evidence);if(proof.registryVerified!==false||proof.status!=='RESOLVED'||!Array.isArray(proof.sources)||proof.sources.length<2||proof.sources.some((s:Row)=>!safeUrl(s.url)||!Number.isFinite(Date.parse(s.retrievedAt))||!evidence.some(e=>e.contentHash===s.contentHash&&e.sourceUrl===s.url&&e.fetchedAt===s.retrievedAt)))throw Error('Company relationship raw evidence missing or upgraded');
  const domain=JSON.parse(entities.get(r.fromId)!.attributes).domain,company=JSON.parse(entities.get(r.toId)!.attributes);
  if(domain!==company.domain||proof.sources.some((s:Row)=>normalizeStoreDomain(new URL(s.url).hostname)!==domain))throw Error('Canonical company relationship source context mismatch');
 }
 for(const e of graph.entities.filter(e=>e.type==='company'))if(!graph.relationships.some(r=>r.toId===e.id))throw Error('Name-only company has no corroborated canonical relationship');
 return true;
}
export async function publishPublicGraph(db:PrismaClient,graph:PublicGraph,bundle:Bundle){
 validatePublicGraph(graph,bundle);
 return db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('commerce-public-graph'))`;
  let inserted=0,duplicates=0;
  // Validate all collisions before any insertion; never silently overwrite another canonical graph.
  for(const e of graph.entities){
   const prior=await tx.noroDataEntity.findFirst({where:{OR:[{id:e.id},{canonicalKey:e.canonicalKey}]}});if(prior&&!same(prior,e))throw Error('Canonical entity conflict; no overwrite');
   const attrs=JSON.parse(e.attributes),candidates=await tx.noroDataEntity.findMany({where:{type:e.type,attributes:{contains:attrs.domain}},take:51});
   if(candidates.length>50)throw Error('Canonical identity candidate scope ambiguous');
   for(const other of candidates){const a=JSON.parse(other.attributes);if(a.domain===attrs.domain&&(e.type==='domain'||a.legalName===attrs.legalName)&&other.id!==e.id)throw Error('Existing alternate canonical identity requires explicit resolution; no duplicate');}
  }
  for(const r of graph.relationships){const prior=await tx.noroDataRelationship.findFirst({where:{OR:[{id:r.id},{fromId:r.fromId,toId:r.toId,kind:r.kind,canonical:true}]}});if(prior&&!same(prior,r))throw Error('Canonical relationship conflict; no overwrite');}
  for(const e of graph.entities){if(await tx.noroDataEntity.findUnique({where:{id:e.id}})){duplicates++;continue;}await tx.noroDataEntity.create({data:{...e,createdAt:new Date(e.createdAt),updatedAt:new Date(e.updatedAt)} as never});inserted++;}
  for(const r of graph.relationships){if(await tx.noroDataRelationship.findUnique({where:{id:r.id}})){duplicates++;continue;}await tx.noroDataRelationship.create({data:{...r,createdAt:new Date(r.createdAt)} as never});inserted++;}
  return {inserted,duplicates};
 },{timeout:10000,maxWait:5000});
}
function same(a:Row,b:Row){return digest(norm(a))===digest(norm(b));}
