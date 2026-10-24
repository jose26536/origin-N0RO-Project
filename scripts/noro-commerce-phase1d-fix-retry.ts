// Bounded supplemental retry of the same local benchmark queue. Never discovers or replaces a domain.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {PrismaClient} from '@prisma/client';
import {CommerceScheduler} from '../src/lib/noro-data/commerce/scheduler';
import {CommerceRepository} from '../src/lib/noro-data/commerce/repository';
import {ShopifyProviderChain} from '../src/lib/noro-data/commerce/provider-chain';
import {PublicReader} from '../src/lib/noro-data/commerce/public-fetch';
import {PublicJsonProvider} from '../src/lib/noro-data/commerce/public-json';
import {ShopifyProvider} from '../src/lib/noro-data/commerce/shopify';
import {classify,summarize} from './noro-commerce-phase1d-fix-benchmark';
async function main(){
 const file='docs/noro-commerce-phase1d-fix-results.json';const x=JSON.parse(await readFile(file,'utf8'));if(!x.finishedAt||new Set(x.attempts.map((r:any)=>r.domain)).size!==500)throw new Error('All original 500 must complete their first pass before supplemental retries');
 const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/noro_phase1dfix')throw new Error('Separate local database only');
 const dbUrl=new URL(url);dbUrl.searchParams.set('connection_limit','24');dbUrl.searchParams.set('pool_timeout','10');const db=new PrismaClient({datasources:{db:{url:dbUrl.href}}});const repo=new CommerceRepository(db);
 const owners=new Map<string,any>(x.stores.map((s:any)=>[s.storeId,s]));const tenants=[...new Set<string>(x.stores.map((s:any)=>s.accountId))];const workers=x.recommendedWorkers??5;const active=new Set<string>();let saves=Promise.resolve();
 const save=()=>{saves=saves.then(async()=>{await writeFile(`${file}.tmp`,JSON.stringify(x,null,2));await rename(`${file}.tmp`,file);});return saves;};
 x.firstPassFinishedAt??=x.finishedAt;x.retryStartedAt??=new Date().toISOString();x.retryRounds??=[];x.retryRuns??=[];x.retryRuns.push({startedAt:new Date().toISOString(),mode:process.argv.includes('--origin-fallback')?'VERIFIED_WWW_ORIGIN_CORRECTION':process.argv.includes('--collection-fallback')?'COLLECTION_FALLBACK':'INITIAL_CORRECTIONS'});
 try{
  if(process.argv.includes('--collection-fallback')||process.argv.includes('--origin-fallback')){
   const latest=new Map<string,any>();for(const r of x.attempts){const prior=latest.get(r.domain);if(!prior||!prior.durableUsable||r.durableUsable)latest.set(r.domain,r);}
   const ids=process.argv.includes('--origin-fallback')?x.collectionFallbackCorrection.storeIds:[...latest.values()].filter(r=>!r.durableUsable&&/Public HTTP 404/.test(r.error??'')).map(r=>r.storeId);if(process.argv.includes('--origin-fallback'))x.originCorrection={storeIds:ids,reason:'HTTP redirect of the homepage does not imply migration of the bare-domain public catalog endpoints. Both origins are checked under robots/access policy, and only normalized www equivalence is used.'};else x.collectionFallbackCorrection={reason:'Existing public collection endpoint supports real positive catalog facts after a missing products route. Always PARTIAL; access denials never use this fallback.',storeIds:ids};
   await db.noroDataCommerceStore.updateMany({where:{id:{in:ids},accountId:{in:tenants}},data:{monitoringStatus:'ACTIVE'}});
   await db.noroDataCommerceJob.updateMany({where:{storeId:{in:ids},accountId:{in:tenants},state:'FAILED',attempts:{lt:5}},data:{state:'QUEUED',dueAt:new Date(),finishedAt:null}});
  }else{
  const aliasFixIds=[...new Set<string>(x.attempts.filter((r:any)=>r.failureClass==='IDENTITY_ALIAS'&&String(r.error).includes('Unproven store identity alias')).map((r:any)=>r.storeId))];
  x.aliasProofCorrection={reason:'Storefront collector accepts JSON shop configuration; alias validation previously accepted assignment configuration only.',storeIds:aliasFixIds,requiresFreshPublicProof:true};
  if(aliasFixIds.length){await db.noroDataCommerceStore.updateMany({where:{id:{in:aliasFixIds},accountId:{in:tenants}},data:{monitoringStatus:'ACTIVE'}});await db.noroDataCommerceJob.updateMany({where:{storeId:{in:aliasFixIds},accountId:{in:tenants},state:'FAILED'},data:{state:'QUEUED',dueAt:new Date(),finishedAt:null}});}
  const emptyIds=[...new Set<string>(x.attempts.filter((r:any)=>r.products===0&&!r.durableUsable&&r.status!=='FAILED').map((r:any)=>r.storeId))];x.emptyCatalogSafetyRetest=emptyIds;
  if(emptyIds.length){await db.noroDataCommerceStore.updateMany({where:{id:{in:emptyIds},accountId:{in:tenants}},data:{monitoringStatus:'ACTIVE'}});await db.noroDataCommerceJob.updateMany({where:{storeId:{in:emptyIds},accountId:{in:tenants},state:'SUCCEEDED'},data:{state:'QUEUED',dueAt:new Date(),finishedAt:null}});}
  const pageFixIds=[...new Set<string>(x.attempts.filter((r:any)=>r.failureClass==='EVIDENCE_LIMIT'&&String(r.error).includes('Source byte limit reached')).map((r:any)=>r.storeId))];x.boundedPageSizeFixRetest=pageFixIds;
  if(pageFixIds.length){await db.noroDataCommerceStore.updateMany({where:{id:{in:pageFixIds},accountId:{in:tenants}},data:{monitoringStatus:'ACTIVE'}});await db.noroDataCommerceJob.updateMany({where:{storeId:{in:pageFixIds},accountId:{in:tenants},state:{in:['QUEUED','FAILED']}},data:{state:'QUEUED',dueAt:new Date(),finishedAt:null}});}
  const currencyFixIds=[...new Set<string>(x.attempts.filter((r:any)=>['CURRENCY_UNAVAILABLE','CURRENCY_CONFLICT'].includes(r.failureClass)).map((r:any)=>r.storeId))];
  x.unpricedCatalogCorrection={reason:'Unknown/conflicting currency preserves non-monetary product facts; price/currency remain NULL, original values retained in raw evidence. No currency default or price signals.',storeIds:currencyFixIds};
  if(currencyFixIds.length){await db.noroDataCommerceStore.updateMany({where:{id:{in:currencyFixIds},accountId:{in:tenants}},data:{monitoringStatus:'ACTIVE'}});await db.noroDataCommerceJob.updateMany({where:{storeId:{in:currencyFixIds},accountId:{in:tenants},state:'FAILED'},data:{state:'QUEUED',dueAt:new Date(),finishedAt:null}});}
  }
  for(let round=0;round<2;round++){
   const jobs=await db.noroDataCommerceJob.findMany({where:{accountId:{in:tenants},state:'QUEUED'}});if(!jobs.length)break;
   const due=Math.min(...jobs.map(j=>j.dueAt.getTime()));const wait=Math.max(0,due-Date.now());if(wait>300000){x.retryDeferredBeyondFiveMinuteWait=true;break;}
   let remaining=wait;while(remaining>0){const slice=Math.min(remaining,5000);await new Promise(r=>setTimeout(r,slice));remaining-=slice;}
   const started=performance.now();const before=x.attempts.length;
   const settled=await Promise.allSettled(Array.from({length:workers},async()=>{const scheduler=new CommerceScheduler(db);while(true){let processed=false;for(const tenant of tenants)if(await scheduler.processOne(async(accountId,storeId,input)=>{
    const owner=owners.get(storeId);if(!owner||owner.accountId!==accountId)throw new Error('Cross tenant execution');if(active.has(storeId))x.duplicates++;active.add(storeId);const start=performance.now();const reader=new PublicReader();const row:any={domain:owner.domain,accountId,storeId,url:input,startedAt:new Date().toISOString(),phase:process.argv.includes('--origin-fallback')?'WWW_ORIGIN_CORRECTION_RETRY':process.argv.includes('--collection-fallback')?'COLLECTION_FALLBACK_RETRY':'BOUNDED_RETRY',profileWorkers:workers};
    try{const c=await new ShopifyProviderChain(new ShopifyProvider(),new PublicJsonProvider(reader),reader).crawl(input,true);row.crawlMs=performance.now()-start;row.products=c.products.length;row.pricedProducts=c.products.filter(p=>p.price!==null&&p.currency!==null).length;row.unpricedProducts=c.products.filter(p=>p.price===null&&p.currency===null).length;row.currencyResolution=c.currencyResolution;row.provider=c.provider;row.collectorCompleteness=c.completeness;row.coverage=c.coverage;row.identity=c.identity;row.evidenceRecords=c.evidence.length;row.evidenceFile=`docs/noro-commerce-phase1d-fix-evidence/retry-${storeId}-${Date.now()}.json.gz`;await writeFile(row.evidenceFile,gzipSync(JSON.stringify({classification:'REAL_PUBLIC_CRAWL',catalog:c})));const result=await repo.ingest(accountId,c);row.persistenceMs=performance.now()-start-row.crawlMs;row.status=c.completeness??(c.complete?'COMPLETE':'PARTIAL');row.snapshotId='snapshotId'in result?result.snapshotId:null;row.ingestedStoreId=result.storeId;row.durableUsable=!!row.snapshotId&&c.products.length>0;if(result.storeId!==storeId)throw new Error('Invalid store mapping');return{completeness:row.status};}
    catch(error){row.status='FAILED';row.error=String(error);row.failureClass=classify(row.error);row.durableUsable=false;row.crawlMs??=performance.now()-start;const evidence=reader.allEvidence();if(!row.evidenceFile&&evidence.length){row.evidenceRecords=evidence.length;row.evidenceFile=`docs/noro-commerce-phase1d-fix-evidence/retry-failed-${storeId}-${Date.now()}.json.gz`;await writeFile(row.evidenceFile,gzipSync(JSON.stringify({classification:'REAL',evidence})));}throw error;}
    finally{active.delete(storeId);row.durationMs=performance.now()-start;row.finishedAt=new Date().toISOString();x.attempts.push(row);await save();console.log(JSON.stringify({retry:round+1,domain:row.domain,status:row.status,products:row.products??0,failure:row.failureClass??null}));}
   },tenant)){processed=true;break;}if(!processed)break;}}));
   x.retryRounds.push({round:round+1,workers,attempts:x.attempts.length-before,elapsedMs:performance.now()-started,workerErrors:settled.flatMap(r=>r.status==='rejected'?[String(r.reason)]:[])});await save();
  }
  for(const tenant of tenants)await new CommerceScheduler(db).reconcile(tenant);
  x.jobs=await db.noroDataCommerceJob.groupBy({by:['state'],where:{accountId:{in:tenants}},_count:true});x.pendingRetries=await db.noroDataCommerceJob.findMany({where:{accountId:{in:tenants},state:'QUEUED'},select:{storeId:true,attempts:true,dueAt:true}});x.events=await db.noroDataCommerceChange.groupBy({by:['eventType'],where:{accountId:{in:tenants}},_count:true});x.observations=await db.noroDataCommerceObservation.count({where:{accountId:{in:tenants}}});x.finishedAt=new Date().toISOString();x.elapsedMs=Date.parse(x.finishedAt)-Date.parse(x.startedAt);x.databaseAfterBytes=Number((await db.$queryRaw<{bytes:bigint}[]>`SELECT pg_database_size(current_database()) AS bytes`)[0].bytes);x.databaseGrowthBytes=x.databaseAfterBytes-x.databaseBeforeBytes;x.summary=summarize(x);await save();
 }finally{await saves;await db.$disconnect();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
