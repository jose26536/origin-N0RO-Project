/** REAL source facts, FIXTURE account/graph ownership, isolated restored database only. */
import {PrismaClient} from '@prisma/client';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {transformBundle,validateBundle,type Bundle} from './launch-commerce-owned-transform';
import {persistOwnedBundle,type PublicationGate} from './launch-commerce-owned-persist';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
import {fingerprintFor} from '../src/lib/noro-data/commerce/intelligence/signals';
import {readShopifyDiscovery} from '../src/lib/noro-data/commerce/lead-discovery';
import {processStoreIntelligence} from '../src/lib/noro-data/commerce/intelligence/processor';
import {auditSignal,fromRow} from '../src/lib/noro-data/commerce/intelligence/repository';
async function main(){
 const url=(await readFile('/private/tmp/noro-v3-backup/local-restore-url.private','utf8')).trim(),u=new URL(url);if(u.hostname!=='127.0.0.1'||u.port!=='55449')throw Error('Exact isolated restored database required');u.searchParams.set('connection_limit','2');
 const patch=process.env.COMMERCE_REHEARSAL_PATCH==='true'; const dir=patch?'/private/tmp/noro-owned-commerce-graph-repair':'/private/tmp/noro-owned-commerce-compact',manifest=JSON.parse(await readFile(dir+'/manifest.json','utf8'));
 const full=process.env.COMMERCE_REHEARSAL_FULL==='true';
 const choices=full||patch?manifest.records:[manifest.records.find((r:any)=>r.counts.signal>0),manifest.records.find((r:any)=>r.counts.signal===0)].filter(Boolean);if(full&&!manifest.complete||!full&&choices.length!==2)throw Error('Completed real source packages required');
 const account=patch?'acct_owned_publication_proof_patch_v3':'acct_owned_publication_rehearsal_v3',db=new PrismaClient({datasourceUrl:u.href}),gates:PublicationGate={accountId:account,proofReference:'FIXTURE_ONLY_LOCAL_AUTH',schemaChecksum:process.env.COMMERCE_MIGRATION_CHECKSUM??'',backupReference:'LOCAL_RESTORED_PRODUCTION_BACKUP',verifyAuthenticatedDestination:async(a,p)=>a===account&&p==='FIXTURE_ONLY_LOCAL_AUTH',verifySchemaAndBackup:async(sum,b)=>sum.length===64&&b==='LOCAL_RESTORED_PRODUCTION_BACKUP'};
 const result:any={reality:'REAL_SOURCE_FACTS_FIXTURE_ACCOUNT_GRAPH_LOCAL_ONLY',productionWrites:0,scope:full?'FULL_1000':patch?'TWO_AMENDED_PROOF_PACKAGES':'TWO_SOURCE_SAMPLES',records:[],checks:[],startedAt:new Date().toISOString()};
 try{
  const before=await db.$queryRawUnsafe<any[]>('SELECT pg_database_size(current_database())::bigint bytes');result.databaseBytesBefore=before[0].bytes.toString();
  for(const entry of choices){
   const compressed=await readFile(dir+'/'+entry.file);if(createHash('sha256').update(compressed).digest('hex')!==entry.sha256)throw Error('Package compressed hash mismatch');const source=JSON.parse(gunzipSync(compressed).toString('utf8'));
   const bundle=transformBundle(source.bundle,account).bundle,graphIds=new Map<string,string>(source.graph.entities.map((e:any)=>[e.id,'fixture-publication-graph:'+digest(e.id)]));
   for(const original of source.graph.entities){const entity={...original,id:graphIds.get(original.id),canonicalKey:'fixture-publication-graph:'+digest(original.canonicalKey),createdAt:new Date(original.createdAt),updatedAt:new Date(original.updatedAt)};const existing=await db.noroDataEntity.findUnique({where:{id:entity.id}});if(!existing)await db.noroDataEntity.create({data:entity});}
   const remap=(value:any):any=>typeof value==='string'?graphIds.get(value)??value:Array.isArray(value)?value.map(remap):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='body'?v:remap(v)])):value;
   const mapped=remap(bundle) as Bundle,signals=new Map<string,string>();for(const signal of mapped.signal){const old=signal.signalId;signal.signalFingerprint=fingerprintFor(signal as any);signal.signalId=digest(['signal',signal.signalFingerprint]);signals.set(old,signal.signalId);}for(const signal of mapped.signal)if(signal.supersedesId)signal.supersedesId=signals.get(signal.supersedesId)??signal.supersedesId;
   validateBundle(mapped);const hash=digest(mapped),first=await persistOwnedBundle(db,mapped,hash,gates),second=await persistOwnedBundle(db,mapped,hash,gates);if(second.inserted!==0)throw Error('Replay inserted duplicate');
   for(const signal of mapped.signal)if(!(await auditSignal(db,fromRow(signal))).valid)throw Error('Persisted signal audit failed');
   let blocked=false;try{await processStoreIntelligence(db,account,mapped.store[0].id);}catch(e){blocked=e instanceof Error&&/read-only/.test(e.message);}if(!blocked)throw Error('Reference-only history replay not blocked');
   const own=await readShopifyDiscovery(db,account,new URLSearchParams({storeId:mapped.store[0].id})),other=await readShopifyDiscovery(db,'acct_unrelated_fixture',new URLSearchParams({storeId:mapped.store[0].id}));if(own.total!==1||other.total!==0)throw Error('Tenant read isolation failed');
   result.records.push({sourceStoreId:entry.sourceStoreId,rowsInserted:first.inserted,replayRowsInserted:second.inserted,duplicatesPrevented:second.duplicates,persistedSignals:mapped.signal.length,readOwn:own.total,readOther:other.total,replayBlocked:blocked});
   if(full&&result.records.length%20===0){await writeFile('docs/launch-execution/owned-publication-full-rehearsal.json',JSON.stringify(result,null,2));console.log(JSON.stringify({processed:result.records.length,inserted:result.records.reduce((n:number,r:any)=>n+r.rowsInserted,0),signalsAudited:result.records.reduce((n:number,r:any)=>n+r.persistedSignals,0)}));}
  }
  const after=await db.$queryRawUnsafe<any[]>('SELECT pg_database_size(current_database())::bigint bytes');result.databaseBytesAfter=after[0].bytes.toString();result.databaseGrowthBytes=(after[0].bytes-BigInt(result.databaseBytesBefore)).toString();result.checks=['Compressed manifest integrity','Raw evidence hashes','Original source timestamps','Bounded transaction persistence','Idempotent replay zero inserts','Signal lineage audit','Own-account discovery','Other-account denial','Reference-only replay refusal'];result.passed=true;
  result.finishedAt=new Date().toISOString();result.totalRows=await db.noroDataCommerceStore.count({where:{accountId:account}});result.visibleCount=(await readShopifyDiscovery(db,account,new URLSearchParams())).total;result.otherVisibleCount=(await readShopifyDiscovery(db,'acct_unrelated_fixture',new URLSearchParams())).total;
  const filename=full?'owned-publication-full-rehearsal.json':patch?'owned-publication-proof-patch-rehearsal.json':'owned-publication-db-rehearsal.json';await writeFile('docs/launch-execution/'+filename,JSON.stringify(result,null,2));console.log(JSON.stringify({...result,records:undefined}));
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Local rehearsal failed');process.exitCode=1;});
