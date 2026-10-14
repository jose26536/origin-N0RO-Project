import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { PrismaClient } from '@prisma/client';
import { CommerceScheduler } from './scheduler';
import { CommerceRepository } from './repository';
import { commerceId } from './identity';
import type { Catalog } from './types';
export async function runPhase1dSyntheticScale(url: string) {
  if (!['127.0.0.1','localhost'].includes(new URL(url).hostname)) throw new Error('Synthetic scale test requires isolated loopback database');
  const db = new PrismaClient({ datasources: { db: { url } }, log: [{ level: 'query', emit: 'event' }] });
  let databaseWriteStatements = 0;
  db.$on('query', event => { if (/^\s*(INSERT|UPDATE|DELETE|ALTER|TRUNCATE)/i.test(event.query)) databaseWriteStatements++; });
  const run = `scale-${randomUUID()}`; const accounts = Array.from({ length: 4 }, (_,i) => `${run}-tenant-${i}`);
  const stores = Array.from({ length: 500 }, (_,i) => { const accountId = accounts[i % accounts.length]; const domain = `${i}.${run}.example`; return { id: commerceId(accountId, domain), accountId, domain, canonicalDomain: domain, name: 'SYNTHETIC LOCAL LOAD FIXTURE', sourceUrl: `https://${domain}`, current: {}, updatedAt: new Date(), nextCrawlAt: new Date(0) }; });
  const calls = new Map<string, number>(); const latency: number[] = []; const faults: string[] = [];
  const expected = new Map(stores.map(s => [s.id, s.accountId]));
  const repo = new CommerceRepository(db); const scheduler = new CommerceScheduler(db);
  try {
    await db.noroDataCommerceStore.createMany({ data: stores });
    const dbBefore = Number((await db.$queryRaw<{bytes:bigint}[]>`SELECT pg_database_size(current_database()) AS bytes`)[0].bytes);
    const before = performance.now();
    let enqueued = 0;
    for (const account of accounts) enqueued += await scheduler.enqueue(500, account);
    const observe = async (account: string, id: string, sourceUrl: string) => {
      if (expected.get(id) !== account) throw new Error('Cross-tenant execution');
      calls.set(id,(calls.get(id) ?? 0)+1);
      const evidenceId=randomUUID();const body=JSON.stringify({ fixture:'synthetic-local-only',id });const observedAt=new Date().toISOString();const domain=new URL(sourceUrl).hostname;
      const catalog:Catalog={domain,name:'SYNTHETIC LOCAL LOAD FIXTURE',url:sourceUrl,provider:'synthetic-no-network',observedAt,complete:true,completeness:'COMPLETE',products:[{id:'fixture-product',title:'SYNTHETIC TEST PRODUCT',handle:'fixture',description:'',category:'Test only',vendor:'Test only',url:sourceUrl+'/products/fixture',price:'1',currency:'USD',collections:[],evidenceId}],evidence:[{id:evidenceId,url:sourceUrl+'/fixture-source',fetchedAt:observedAt,sha256:createHash('sha256').update(body).digest('hex'),body,contentType:'application/json'}],pageHash:'fixture',storeEvidenceId:evidenceId,homeEvidenceId:evidenceId};
      return repo.ingest(account,catalog);
    };
    const workers = await Promise.allSettled(Array.from({length:8},async(_,worker)=>{
      const account=accounts[worker%accounts.length];const workerScheduler=new CommerceScheduler(db);
      while(true){const started=performance.now();if(!await workerScheduler.processOne(observe,account))break;latency.push(performance.now()-started);}
    }));
    for(const worker of workers)if(worker.status==='rejected')faults.push(worker.reason instanceof Error?worker.reason.message:'Worker failed');
    const elapsedMs=performance.now()-before;
    const jobs=await db.noroDataCommerceJob.findMany({where:{accountId:{in:accounts}}});
    const persisted=await db.noroDataCommerceObservation.findMany({where:{accountId:{in:accounts}},select:{accountId:true,storeId:true}});
    const events=await db.noroDataCommerceChange.findMany({where:{accountId:{in:accounts}},select:{accountId:true,storeId:true}});
    let crossTenantLeaks=persisted.filter(o=>expected.get(o.storeId)!==o.accountId).length+events.filter(o=>expected.get(o.storeId)!==o.accountId).length;
    for(const account of accounts){const foreignStore=stores.find(s=>s.accountId!==account)!;if(await repo.query(account,'stores',foreignStore.id,new URLSearchParams())!==null)crossTenantLeaks++;}
    latency.sort((a,b)=>a-b);const medianMs=latency[Math.floor(latency.length/2)]??Infinity;const p95Ms=latency[Math.floor(latency.length*.95)]??Infinity;const p99Ms=latency[Math.floor(latency.length*.99)]??Infinity;const dbAfter=Number((await db.$queryRaw<{bytes:bigint}[]>`SELECT pg_database_size(current_database()) AS bytes`)[0].bytes);
    const duplicates=[...calls.values()].reduce((n,v)=>n+Math.max(0,v-1),0);const processed=jobs.filter(j=>j.state==='SUCCEEDED').length;
    const integrity=await db.$queryRaw<{ok:boolean}[]>`SELECT NOT EXISTS (SELECT 1 FROM "NoroDataCommerceObservation" o LEFT JOIN "NoroDataCommerceSnapshot" s ON s."id"=o."snapshotId" AND s."accountId"=o."accountId" AND s."storeId"=o."storeId" WHERE s."id" IS NULL) AS ok`;
    const version=await db.$queryRaw<{version:string}[]>`SELECT version()`;
    return { testType:'SYNTHETIC_SCHEDULER_WITH_REAL_LOCAL_POSTGRESQL', realPublicCrawls:0, stores:500, tenants:4, enqueued, jobsProcessed:processed, duplicateExecutions:duplicates, crossTenantLeaks, medianOrchestrationMs:medianMs,p95OrchestrationMs:p95Ms,p99OrchestrationMs:p99Ms,databaseGrowthBytes:dbAfter-dbBefore,elapsedMs,jobsPerHour:processed*3600000/elapsedMs,databaseWriteStatements,observationsInserted:persisted.length,eventsInserted:events.length,databaseIntegrity:integrity[0].ok?'PASS':'FAIL',workerFailures:faults,duplicatePrevention:'Unique account/store job + SKIP LOCKED claims + whole-crawl advisory lock; 8 concurrent workers',failureBehavior:'Separate scheduler tests inject transient errors, access blocks and expired leases; this throughput run injects no collector failures',bottleneck:'Local SQL transactions and observation/index writes; no network collector cost measured',databaseVersion:version[0].version,pass:enqueued===500&&processed===500&&calls.size===500&&duplicates===0&&crossTenantLeaks===0&&medianMs<500&&integrity[0].ok&&faults.length===0};
  } finally { await db.$disconnect(); }
}
