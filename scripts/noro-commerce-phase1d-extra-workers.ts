// Supplemental bounded workers share only the isolated durable queue, never report-file writes.
import { readFile,writeFile,mkdir,rename } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { PrismaClient } from '@prisma/client';
import { CommerceScheduler } from '../src/lib/noro-data/commerce/scheduler';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
import { ShopifyProviderChain } from '../src/lib/noro-data/commerce/provider-chain';
async function main(){
 const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;if(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname)||!new URL(url).pathname.includes('phase1d'))throw new Error('Dedicated local test database only');
 const data=JSON.parse(await readFile('docs/noro-commerce-phase1d-results.json','utf8'));const u=new URL(url);u.searchParams.set('connection_limit','32');u.searchParams.set('pool_timeout','30');const db=new PrismaClient({datasources:{db:{url:u.href}}});const repo=new CommerceRepository(db);const rows:any[]=[];let writes=Promise.resolve();const directory='docs/noro-commerce-phase1d-evidence';await mkdir(directory,{recursive:true});
 const serial=process.argv.includes('--finish-unattempted');const report=serial?'docs/noro-commerce-phase1d-serial-results.json':'docs/noro-commerce-phase1d-extra-worker-results.json';const remaining=new Map<string,number>();
 if(serial){const extra=JSON.parse(await readFile('docs/noro-commerce-phase1d-extra-worker-results.json','utf8'));const attempted=[...new Set([...data.crawls,...extra].map((r:any)=>r.storeId))];const pending=await db.noroDataCommerceStore.findMany({where:{accountId:{in:data.tenants},id:{notIn:attempted}},select:{id:true,accountId:true}});for(const p of pending)remaining.set(p.accountId,(remaining.get(p.accountId)??0)+1);await db.noroDataCommerceJob.updateMany({where:{storeId:{in:pending.map(p=>p.id)},accountId:{in:data.tenants},state:'QUEUED'},data:{dueAt:new Date(0)}});console.log('SERIAL_PENDING',pending.length);}
 try{await Promise.all(Array.from({length:serial?1:12},async(_,i)=>{for(const tenant of serial?data.tenants:[data.tenants[i%4]]){const worker=new CommerceScheduler(db);let completed=0;while((!serial||completed<(remaining.get(tenant)??0))&&await worker.processOne(async(accountId,storeId,url)=>{
  const startedAt=new Date().toISOString();const start=performance.now();let r:any={accountId,storeId,url,startedAt,workerGroup:serial?'SERIAL_UNATTEMPTED':'SUPPLEMENTAL_12'};
  try{const c=await new ShopifyProviderChain().crawl(url,true);const f=`${directory}/crawl-extra-${storeId}-${Date.now()}.json.gz`;await writeFile(f,gzipSync(JSON.stringify({classification:'REAL',evidence:c.evidence})));r={...r,status:c.completeness??(c.complete?'COMPLETE':'PARTIAL'),provider:c.provider,products:c.products.length,evidenceRecords:c.evidence.length,evidenceFile:f,providerAttempts:c.providerAttempts,coverage:c.coverage,responses:c.evidence.map(e=>({url:e.url,status:e.status,byteSize:e.byteSize}))};const result=await repo.ingest(accountId,c);r.ingestion={storeId:result.storeId,cached:result.cached,changeCount:result.changes.length};return{completeness:r.status};}
  catch(error){r.status=/blocked|403|401|policy/i.test(String(error))?'BLOCKED':'FAILED';r.reason=String(error);throw error;}
  finally{r.durationMs=performance.now()-start;rows.push(r);writes=writes.then(async()=>{await writeFile(`${report}.tmp`,JSON.stringify(rows,null,2));await rename(`${report}.tmp`,report);});await writes;console.log('EXTRA',rows.length,url,r.status);}
 },tenant)){completed++;}}}));}finally{await db.$disconnect();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
