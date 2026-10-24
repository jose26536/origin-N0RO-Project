// Explicit local-only benchmark. No application startup imports this entrypoint.
import { readFile, writeFile, mkdir, rename, stat } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
import { CommerceScheduler } from '../src/lib/noro-data/commerce/scheduler';
import { StoreRegistry } from '../src/lib/noro-data/commerce/registry';
import { ShopifyProviderChain } from '../src/lib/noro-data/commerce/provider-chain';
import type { Catalog } from '../src/lib/noro-data/commerce/types';
import { PublicReader } from '../src/lib/noro-data/commerce/public-fetch';
import { PublicJsonProvider } from '../src/lib/noro-data/commerce/public-json';
import { ShopifyProvider } from '../src/lib/noro-data/commerce/shopify';
const reportFile='docs/noro-commerce-phase1d-fix-results.json';
const directory='docs/noro-commerce-phase1d-fix-evidence';
export function percentile(values:number[],p:number){const a=values.slice().sort((a,b)=>a-b);return a.length?a[Math.min(a.length-1,Math.ceil(a.length*p)-1)]:null;}
async function main(){
 const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
 if(!url||!['localhost','127.0.0.1'].includes(new URL(url).hostname)||new URL(url).pathname!=='/noro_phase1dfix')throw new Error('Separate local phase1dfix database required');
 const csv=await readFile('docs/noro-shopify-500-domains.csv','utf8');const csvSha256=createHash('sha256').update(csv).digest('hex');
 const original=JSON.parse(await readFile('docs/noro-commerce-phase1d-results.json','utf8'));
 const domains=csv.trim().split('\n').slice(1).map(line=>line.split(',')[0]);
 if(domains.length!==500||new Set(domains).size!==500)throw new Error('Original 500 unique domains required');
 const accepted=new Map<string,any>(original.accepted.map((r:any)=>[r.domain,r]));
 if(domains.some(d=>!accepted.has(d)))throw new Error('Dataset differs from original verified set');
 await mkdir(directory,{recursive:true});
 const localUrl=new URL(url);localUrl.searchParams.set('connection_limit','24');localUrl.searchParams.set('pool_timeout','10');
 const db=new PrismaClient({datasources:{db:{url:localUrl.href}},log:[{level:'query',emit:'event'}]});
 let writeStatements=0;db.$on('query',e=>{if(/^\s*(INSERT|UPDATE|DELETE)/i.test(e.query))writeStatements++;});
 const repo=new CommerceRepository(db);const registry=new StoreRegistry(db);const run=randomUUID();
 const result:any={classification:'REAL_PUBLIC_CRAWL',startedAt:new Date().toISOString(),dataset:'docs/noro-shopify-500-domains.csv',csvSha256,before:{durableUsable:222,total:500},profiles:[],attempts:[],stores:[],telemetry:[],duplicates:0,artifactsCompressedBytes:0,limitations:['Concurrency profiles use disjoint deterministic slices, not an identical workload; throughput differences are descriptive, not causal.','Initial FIRST_OBSERVED_PRODUCT events represent baseline collection, not merchant launches.','Failed attempts can have raw public evidence without a finalized catalog.']};
 let saves=Promise.resolve();const save=()=>{saves=saves.then(async()=>{await writeFile(`${reportFile}.tmp`,JSON.stringify(result,null,2));await rename(`${reportFile}.tmp`,reportFile);});return saves;};
 const active=new Set<string>();let timer:ReturnType<typeof setInterval>|undefined;
 const bytes=async()=>Number((await db.$queryRaw<{bytes:bigint}[]>`SELECT pg_database_size(current_database()) AS bytes`)[0].bytes);
 try{
  result.databaseBeforeBytes=await bytes();result.registrationDurationMs=0;let offset=0;
  // These profiles together attempt every original store exactly once before any retries.
  for(const [requestedWorkers,count]of [[1,5],[2,10],[5,25],[10,50],[20,100],[0,310]]){
   const stable=result.profiles.filter((p:any)=>p.finishedAt&&!p.workerErrors.length&&Object.keys(p.failureCounts).every(k=>!['TRANSACTION_EXPIRED','POOL_EXHAUSTION','ENGINE_ERROR','LOCK_ERROR','OTHER'].includes(k))&&p.maximumTelemetryTickGapMs<30000);
   const workers=requestedWorkers||Math.max(1,...stable.map((p:any)=>p.workers));if(!requestedWorkers)result.recommendedWorkers=workers;
   const group=`${run}-${offset}`;const tenants=Array.from({length:4},(_,i)=>`phase1dfix-${group}-tenant${i}`);
   const registrationStart=performance.now();
   const members:{domain:string;storeId:string;accountId:string;profileWorkers:number}[]=[];for(let i=0;i<count;i++){
    const domain=domains[offset+i];const source=accepted.get(domain)!;const raw=JSON.parse(gunzipSync(await readFile(source.evidenceFile)).toString()).evidence;
    const registered=await registry.register(tenants[i%4],source,{platform:'shopify',provider:'shopify-storefront-public',method:'ORIGINAL_PHASE1D_VERIFICATION_EVIDENCE',evidence:raw});
    members.push({domain,storeId:registered.store.id,accountId:tenants[i%4],profileWorkers:workers});
   }
   result.registrationDurationMs+=performance.now()-registrationStart;
   result.stores.push(...members);offset+=count;const scheduler=new CommerceScheduler(db);const enqueueStart=performance.now();let enqueued=0;for(const tenant of tenants)enqueued+=await scheduler.enqueue(1000,tenant);
   const profile:any={workers,count,enqueued,enqueueMs:performance.now()-enqueueStart,classification:'REAL_PUBLIC_CRAWL',startedAt:new Date().toISOString(),firstAttemptIndex:result.attempts.length,dbPoolWaitLatencyMs:null,dbCpu:null,dbMemory:null};result.profiles.push(profile);await save();
   const started=performance.now();const writeBefore=writeStatements;let sampling=false;let maximumGap=0;let previousTick=Date.now();
   timer=setInterval(()=>{const now=Date.now();maximumGap=Math.max(maximumGap,now-previousTick);previousTick=now;if(sampling)return;sampling=true;
    void Promise.all([db.noroDataCommerceJob.groupBy({by:['state'],where:{accountId:{in:tenants}},_count:true}),db.$queryRaw<any[]>`SELECT state,wait_event_type,count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() GROUP BY state,wait_event_type`]).then(([queue,activity])=>result.telemetry.push({at:new Date().toISOString(),workers,queue,activity})).catch(()=>{profile.telemetryErrors=(profile.telemetryErrors??0)+1;}).finally(()=>{sampling=false;});
   },5000);
   const observe=async(accountId:string,storeId:string,input:string)=>{
    if(active.has(storeId))result.duplicates++;active.add(storeId);const start=performance.now();let crawlEnded:number|undefined;
    const reader=new PublicReader();
    const row:any={accountId,storeId,domain:members.find(m=>m.storeId===storeId)?.domain,url:input,startedAt:new Date().toISOString(),profileWorkers:workers};
    try{
     const catalog=await new ShopifyProviderChain(new ShopifyProvider(),new PublicJsonProvider(reader),reader).crawl(input,true);crawlEnded=performance.now();row.crawlMs=crawlEnded-start;row.products=catalog.products.length;row.collectorCompleteness=catalog.completeness;row.provider=catalog.provider;row.coverage=catalog.coverage;row.identity=catalog.identity;row.evidenceRecords=catalog.evidence.length;
     const evidenceReferences=[];for(const e of catalog.evidence){const compressed=gzipSync(e.body);const path=`${directory}/body-${e.sha256}.txt.gz`;try{await stat(path);}catch{await writeFile(path,compressed);result.artifactsCompressedBytes+=compressed.length;}const{body:_body,...metadata}=e;evidenceReferences.push({...metadata,bodyFile:path});}
     const evidenceFile=`${directory}/attempt-${storeId}-${Date.now()}.json`;await writeFile(evidenceFile,JSON.stringify({classification:'REAL',catalog:{...catalog,evidence:evidenceReferences}},null,2));row.evidenceFile=evidenceFile;
     const persisted=await repo.ingest(accountId,catalog);row.persistenceMs=performance.now()-crawlEnded;row.snapshotId='snapshotId' in persisted?persisted.snapshotId:undefined;row.ingestedStoreId=persisted.storeId;
     if(persisted.storeId!==storeId)throw new Error('Invalid store mapping');
     row.status=catalog.completeness??(catalog.complete?'COMPLETE':'PARTIAL');row.durableUsable=!!row.snapshotId&&catalog.products.length>0;
     return{completeness:row.status};
    }catch(error){row.status='FAILED';row.error=String(error);row.failureClass=classify(row.error);row.durableUsable=false;row.crawlMs??=performance.now()-start;
     if(!row.evidenceFile&&reader.allEvidence().length){const evidenceReferences=[];for(const e of reader.allEvidence()){const compressed=gzipSync(e.body);const path=`${directory}/body-${e.sha256}.txt.gz`;try{await stat(path);}catch{await writeFile(path,compressed);result.artifactsCompressedBytes+=compressed.length;}const{body:_body,...metadata}=e;evidenceReferences.push({...metadata,bodyFile:path});}row.evidenceRecords=evidenceReferences.length;row.evidenceFile=`${directory}/failed-${storeId}-${Date.now()}.json`;await writeFile(row.evidenceFile,JSON.stringify({classification:'REAL',failure:row.failureClass,evidence:evidenceReferences},null,2));}
     throw error;}
    finally{row.durationMs=performance.now()-start;row.finishedAt=new Date().toISOString();active.delete(storeId);result.attempts.push(row);await save();console.log(JSON.stringify({attempt:result.attempts.length,domain:row.domain,status:row.status,products:row.products??0,failure:row.failureClass??null,durationMs:Math.round(row.durationMs)}));}
   };
   const settled=await Promise.allSettled(Array.from({length:workers},async()=>{const worker=new CommerceScheduler(db);while(true){let processed=false;for(const tenant of tenants)if(await worker.processOne(observe,tenant)){processed=true;break;}if(!processed)break;}}));
   clearInterval(timer);timer=undefined;while(sampling)await new Promise(r=>setTimeout(r,50));
   profile.workerErrors=settled.flatMap(r=>r.status==='rejected'?[String(r.reason)]:[]);profile.finishedAt=new Date().toISOString();profile.elapsedMs=performance.now()-started;profile.maximumTelemetryTickGapMs=maximumGap;
   const attempts=result.attempts.slice(profile.firstAttemptIndex);profile.attempts=attempts.length;profile.usable=attempts.filter((r:any)=>r.durableUsable).length;profile.jobsPerHour=attempts.length*3600000/profile.elapsedMs;profile.sqlWriteStatements=writeStatements-writeBefore;
   profile.failureCounts=Object.fromEntries([...new Set(attempts.map((r:any)=>r.failureClass).filter(Boolean))].map(k=>[k,attempts.filter((r:any)=>r.failureClass===k).length]));profile.medianCrawlMs=percentile(attempts.map((r:any)=>r.crawlMs),.5);profile.p95CrawlMs=percentile(attempts.map((r:any)=>r.crawlMs),.95);profile.p99CrawlMs=percentile(attempts.map((r:any)=>r.crawlMs),.99);await save();
  }
  // Capture queue recovery separately; retries are not hidden in a success-only denominator.
  const tenants=[...new Set<string>(result.stores.map((s:any)=>s.accountId))];result.reconciledExpiredJobs=0;for(const tenant of tenants)result.reconciledExpiredJobs+=await new CommerceScheduler(db).reconcile(tenant);result.jobs=await db.noroDataCommerceJob.groupBy({by:['state'],where:{accountId:{in:tenants}},_count:true});
  const snapshots=await db.noroDataCommerceSnapshot.findMany({where:{accountId:{in:tenants}},select:{id:true,accountId:true,storeId:true,complete:true,completeness:true}});
  const owners=new Map(result.stores.map((s:any)=>[s.storeId,s.accountId]));let leaks=0;const isolationQuery={where:{accountId:{in:tenants}},select:{accountId:true,storeId:true}};for(const rows of await Promise.all([db.noroDataCommerceObservation.findMany(isolationQuery),db.noroDataCommerceEvidence.findMany(isolationQuery),db.noroDataCommerceChange.findMany(isolationQuery)])){leaks+=rows.filter(r=>owners.get(r.storeId)!==r.accountId).length;}
  result.crossTenantLeaks=leaks;result.snapshots=snapshots.length;result.events=await db.noroDataCommerceChange.groupBy({by:['eventType'],where:{accountId:{in:tenants}},_count:true});result.observations=await db.noroDataCommerceObservation.count({where:{accountId:{in:tenants}}});
  result.databaseAfterBytes=await bytes();result.databaseGrowthBytes=result.databaseAfterBytes-result.databaseBeforeBytes;result.finishedAt=new Date().toISOString();result.elapsedMs=Date.parse(result.finishedAt)-Date.parse(result.startedAt);
  result.summary=summarize(result);if(createHash('sha256').update(await readFile('docs/noro-shopify-500-domains.csv')).digest('hex')!==csvSha256)throw new Error('Dataset changed during benchmark');await save();
 }finally{if(timer)clearInterval(timer);await saves;await db.$disconnect();}
}
export function classify(error:string){if(/CURRENCY_CONFLICT/.test(error))return'CURRENCY_CONFLICT';if(/CURRENCY_UNAVAILABLE/.test(error))return'CURRENCY_UNAVAILABLE';if(/expired transaction|Transaction already closed/.test(error))return'TRANSACTION_EXPIRED';if(/Unable to start.*transaction|pool.*timeout/i.test(error))return'POOL_EXHAUSTION';if(/Engine|Transaction not found/.test(error))return'ENGINE_ERROR';if(/lost.*lease|already running/.test(error))return'LOCK_ERROR';if(/identity|mapping/.test(error))return'IDENTITY_ALIAS';if(/blocked|policy|403|401|429|challenge/i.test(error))return'HTTP_BLOCKED';if(/ENOTFOUND/.test(error))return'DNS_RESOLUTION_FAILURE';if(/byte limit|budget reached|Source too large/.test(error))return'EVIDENCE_LIMIT';if(/timeout|fetch failed|network/i.test(error))return'NETWORK_TIMEOUT';return'OTHER';}
export function summarize(result:any){
 const best=new Map<string,any>();for(const r of result.attempts){const old=best.get(r.domain);if(!old||!old.durableUsable||r.durableUsable)best.set(r.domain,r);}
 const rows=[...best.values()];const times=result.attempts.map((r:any)=>r.crawlMs).filter(Number.isFinite);const usable=rows.filter(r=>r.durableUsable);
 return{attempted:best.size,attempts:result.attempts.length,durableUsable:usable.length,
 pricedCatalogs:usable.filter(r=>(r.pricedProducts??r.products)>0).length,
 unpricedCatalogs:usable.filter(r=>r.pricedProducts===0&&r.unpricedProducts>0).length,
 complete:usable.filter(r=>r.status==='COMPLETE').length,partial:usable.filter(r=>r.status==='PARTIAL').length,unknown:usable.filter(r=>r.status==='UNKNOWN').length,blocked:usable.filter(r=>r.status==='BLOCKED').length,failed:rows.filter(r=>!r.durableUsable).length,
 medianCrawlMs:percentile(times,.5),p95CrawlMs:percentile(times,.95),p99CrawlMs:percentile(times,.99),realStoresPerHour:best.size*3600000/result.elapsedMs,evidenceRecords:result.attempts.reduce((n:number,r:any)=>n+(r.evidenceRecords??0),0),
 status:best.size===500&&usable.length>=475&&result.duplicates===0&&result.crossTenantLeaks===0?'PASS':'NEEDS_WORK'};
}

if(process.argv[1]?.endsWith('noro-commerce-phase1d-fix-benchmark.ts'))main().catch(error=>{console.error(error);process.exitCode=1;});
