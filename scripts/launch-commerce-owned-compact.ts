/** Existing corpus -> read-only evidence-chain publication. No new collection or production writes. */
import {PrismaClient} from '@prisma/client';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {ownedTables,validateBundle,transformBundle,type Bundle} from './launch-commerce-owned-transform';
function csv(text:string){const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(cell.replace(/\r$/,''));cell='';if(c==='\n'){rows.push(row);row=[];}}else cell+=c;}if(quoted)throw Error('Malformed source CSV');if(cell||row.length){row.push(cell);rows.push(row);}const header=rows.shift()!;return rows.filter(r=>r.length>1).map(r=>Object.fromEntries(header.map((k,i)=>[k,r[i]??''])));}
const select={id:true,accountId:true,domain:true,name:true,sourceUrl:true,updatedAt:true,canonicalDomain:true,domainEntityId:true,platform:true,discoveredAt:true,discoverySource:true,firstObservedAt:true,lastObservedAt:true,lastSuccessfulCrawlAt:true,nextCrawlAt:true,monitoringStatus:true,crawlStatus:true,crawlFailureReason:true,crawlInterval:true,provider:true,createdAt:true} as const;
async function main(){
 const u=new URL(process.env.COMMERCE_SOURCE_DATABASE_URL??'');if(u.hostname!=='127.0.0.1')throw Error('Local source only');u.searchParams.set('connection_limit','1');
 const existing=JSON.parse(await readFile('docs/noro-commerce-phase2-5-evidence/recrawl.json','utf8')).stores,added=JSON.parse(await readFile('/private/tmp/noro-phase3-3/ingest.json','utf8')).stores;
 const cohort=[...existing,...added],proofs=csv(await readFile('docs/noro-commerce-phase3-3-domains.csv','utf8')),proofMap=new Map(proofs.map(p=>[p.canonical_domain,p]));
 if(cohort.length!==1000||new Set(cohort.map(s=>s.storeId)).size!==1000||proofMap.size!==1000||proofs.some(p=>p.verification_status!=='ACTIVE_VERIFIED_SHOPIFY'))throw Error('Exact1000 verified corpus required');
 const equivalence=JSON.parse(await readFile('docs/launch-execution/owned-signal-equivalence.json','utf8'));if(!equivalence.passed||equivalence.signalsIdentical!==205||equivalence.observationGroups!==248)throw Error('All original signal equivalence proof required');
 const dir=process.env.COMMERCE_COMPACT_DIRECTORY??'/private/tmp/noro-owned-commerce-compact';if(!dir.startsWith('/private/tmp/'))throw Error('Keep corpus artifacts outside release');await mkdir(dir,{recursive:true,mode:0o700});
 const db=new PrismaClient({datasourceUrl:u.href}),destination=process.env.COMMERCE_DESTINATION_ACCOUNT_ID;
 let manifest:any={version:'account-owned-evidence-chain-v1',scope:'EVIDENCE_CHAIN_ONLY',readOnly:true,sourceStoreCount:1000,sourceSignals:205,createdAt:new Date().toISOString(),destinationAccountId:destination??null,records:[],failures:[],productionWrites:0};
 try{const saved=JSON.parse(await readFile(dir+'/manifest.json','utf8'));if(saved.version===manifest.version&&saved.destinationAccountId===manifest.destinationAccountId){manifest={...saved,failures:[],completedAt:undefined,complete:false};}}catch{}
 try{
 await db.$executeRawUnsafe('SET default_transaction_read_only = on');
 for(const c of cohort){try{
  const done=manifest.records.find((r:any)=>r.sourceStoreId===c.storeId);if(done){const bytes=await readFile(dir+'/'+done.file);if(createHash('sha256').update(bytes).digest('hex')!==done.sha256)throw Error('Saved checkpoint package hash mismatch');continue;}
  const s=await db.noroDataCommerceStore.findFirstOrThrow({where:{id:c.storeId,accountId:c.accountId},select});
  const signals=await db.noroDataCommerceSignal.findMany({where:{storeId:s.id,accountId:s.accountId},orderBy:{signalId:'asc'}});
  const latest=await db.noroDataCommerceAssessment.findFirst({where:{accountId:s.accountId,storeId:s.id,kind:'COMPANY_RESOLUTION'},orderBy:{observedAt:'desc'}});
  const aliases=await db.noroDataCommerceStoreAlias.findMany({where:{accountId:s.accountId,storeId:s.id},orderBy:{id:'asc'}});
  const identityDomains=new Set([s.canonicalDomain,s.domain,...aliases.map(a=>a.domain)].filter(Boolean));
  const matchedProofs=proofs.filter(p=>identityDomains.has(p.canonical_domain)||identityDomains.has(p.domain));
  if(matchedProofs.length!==1)throw Error('Verification evidence missing or ambiguous');const proof=matchedProofs[0];
  const obsIds=[...new Set(signals.flatMap(r=>r.observationIds))],eventIds=[...new Set(signals.flatMap(r=>r.eventIds))];
  const observations=await db.noroDataCommerceObservation.findMany({where:{accountId:s.accountId,storeId:s.id,id:{in:obsIds}},orderBy:{id:'asc'}}),events=await db.noroDataCommerceChange.findMany({where:{accountId:s.accountId,storeId:s.id,id:{in:eventIds}},orderBy:{id:'asc'}});
  const evidenceIds=[...new Set([...signals.flatMap(r=>r.evidenceIds),...observations.flatMap(r=>r.evidenceIds),...events.flatMap(r=>r.evidenceIds),...aliases.flatMap(r=>r.evidenceIds)])];
  const evidence=await db.noroDataCommerceEvidence.findMany({where:{accountId:s.accountId,storeId:s.id,id:{in:evidenceIds}},orderBy:{id:'asc'}});
  const latestPayload=latest?.payload as Record<string,any>|undefined,resolved=latestPayload?.status==='RESOLVED';
  const graphIds=[...new Set([s.domainEntityId,...signals.flatMap(r=>[r.domainId,r.companyId]),...(resolved?[latestPayload?.companyId]:[])].filter((v):v is string=>typeof v==='string'&&!!v))];
  const entities=await db.noroDataEntity.findMany({where:{id:{in:graphIds}},orderBy:{id:'asc'}});if(entities.length!==graphIds.length||entities.some(e=>e.storagePolicy!=='reusable_attributed'||JSON.parse(e.attributes).accountId))throw Error('Public canonical graph validation failed');
  const relationships=await db.noroDataRelationship.findMany({where:{fromId:{in:graphIds},toId:{in:graphIds},kind:'RESOLVES_TO',canonical:true},orderBy:{id:'asc'}});
  const relationshipHashes=relationships.flatMap(r=>JSON.parse(r.evidence).sources??[]).map((r:any)=>r.contentHash).filter((v:unknown):v is string=>typeof v==='string');
  const discovery=await db.noroDataCommerceDiscoveryEvidence.findMany({where:{accountId:s.accountId,storeId:s.id,OR:[{method:{not:'commerce-official-legal-v1'}},...(resolved&&latest?[{id:{in:latest.evidenceIds}}]:[]),{contentHash:{in:relationshipHashes}}]},orderBy:{id:'asc'}});
  const latestSnapshot=await db.noroDataCommerceSnapshot.findFirst({where:{accountId:s.accountId,storeId:s.id},orderBy:{observedAt:'desc'},select:{id:true}});
  const snapIds=[...new Set([...observations.map(o=>o.snapshotId),...evidence.map(e=>e.snapshotId),...(latestSnapshot?[latestSnapshot.id]:[])])];
  const refs=await db.$queryRawUnsafe<any[]>(`SELECT id,"accountId","storeId","observedAt",complete,completeness,encode(sha256(convert_to(catalog::text,'UTF8')),'hex') AS "sourceCatalogHash",CASE WHEN jsonb_typeof(catalog->'products')='array' THEN jsonb_array_length(catalog->'products') ELSE NULL END AS "productCount",catalog->>'provider' AS provider FROM "NoroDataCommerceSnapshot" WHERE "accountId"=$1 AND "storeId"=$2 AND id=ANY($3::text[]) ORDER BY id`,s.accountId,s.id,snapIds);
  const snapshots=refs.map(r=>({id:r.id,accountId:r.accountId,storeId:r.storeId,observedAt:r.observedAt,complete:false,completeness:'UNKNOWN',catalog:{publicationScope:'CATALOG_REFERENCE_ONLY',sourceSnapshotId:r.id,sourceCatalogHash:r.sourceCatalogHash,hashMethod:'postgres-jsonb-text-sha256',productCount:r.productCount,provider:r.provider,originalComplete:r.complete,originalCompleteness:r.completeness},changes:[]}));
  const catalogRef=snapshots.find(r=>r.id===latestSnapshot?.id)?.catalog??null;
  const assessment=resolved&&latest?[latest]:latest?[{...latest,payload:{status:latestPayload?.status??'UNRESOLVED',companyId:null,legalName:null,registryVerified:false,sourceAssessmentId:latest.id,sourcePayloadHash:createHash('sha256').update(JSON.stringify(latest.payload)).digest('hex'),publicationScope:'IDENTITY_STATUS_REFERENCE_ONLY',limitations:['Unresolved candidate facts are not published as verified identity.']},evidenceIds:[]}]:[];
  const bundle=JSON.parse(JSON.stringify({store:[{...s,current:{publicationScope:'EVIDENCE_CHAIN_ONLY',verification:proof,catalogReference:catalogRef},monitoringStatus:'PAUSED',crawlStatus:'IDLE',crawlFailureReason:null}],product:[],snapshot:snapshots,evidence,discoveryEvidence:discovery,observation:observations,change:events,assessment,alias:aliases,signal:signals})) as Bundle;
  validateBundle(bundle);
  const data={...(destination?transformBundle(bundle,destination):{bundle}),graph:JSON.parse(JSON.stringify({entities,relationships})),scope:'EVIDENCE_CHAIN_ONLY'},raw=JSON.stringify(data),gzip=gzipSync(raw),file=s.id+'.json.gz';await writeFile(dir+'/'+file+'.tmp',gzip,{mode:0o600});await rename(dir+'/'+file+'.tmp',dir+'/'+file);
  manifest.records.push({sourceStoreId:s.id,domain:s.canonicalDomain??s.domain,file,counts:Object.fromEntries(ownedTables.map(t=>[t,bundle[t].length])),logicalBytes:Buffer.byteLength(raw),compressedBytes:gzip.length,sha256:createHash('sha256').update(gzip).digest('hex')});
 }catch(e){manifest.failures.push({storeId:c.storeId,error:e instanceof Error?e.message:'Package failure'});}
 if((manifest.records.length+manifest.failures.length)%50===0){await writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2),{mode:0o600});console.log(JSON.stringify({processed:manifest.records.length+manifest.failures.length,valid:manifest.records.length,failed:manifest.failures.length,compressedBytes:manifest.records.reduce((n:number,r:any)=>n+r.compressedBytes,0)}));}
 }
 manifest.complete=manifest.records.length===1000&&manifest.failures.length===0;manifest.logicalBytes=manifest.records.reduce((n:number,r:any)=>n+r.logicalBytes,0);manifest.compressedBytes=manifest.records.reduce((n:number,r:any)=>n+r.compressedBytes,0);await writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2),{mode:0o600});console.log(JSON.stringify({complete:manifest.complete,valid:manifest.records.length,failed:manifest.failures.length,logicalBytes:manifest.logicalBytes,compressedBytes:manifest.compressedBytes,productionWrites:0}));
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Compact package failed');process.exitCode=1;});
