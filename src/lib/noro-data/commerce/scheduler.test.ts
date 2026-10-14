import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CommerceScheduler, withStoreCrawlLock, RETRY_DELAYS_MS, MAX_ATTEMPTS, LEASE_MS } from './scheduler';
import { localTestDatabase, testDatabaseUrl } from './test-database';
import { AccessBlocked } from './access-policy';
const opts = { skip: !testDatabaseUrl };
async function seed(db: ReturnType<typeof localTestDatabase>, account: string, count = 1) {
  for (let i=0;i<count;i++) await db.noroDataCommerceStore.create({data:{id:`${account}-${i}`,accountId:account,domain:`${i}.${account}.example`,name:'Test-only store',sourceUrl:`https://${i}.${account}.example`,current:{},updatedAt:new Date(),nextCrawlAt:new Date(0)}});
}
test('durable queue survives new clients; concurrent enqueue and worker claim execute a store once',opts,async()=>{
  let db=localTestDatabase();const account=`restart-${randomUUID()}`;await seed(db,account,4);
  await Promise.all([new CommerceScheduler(db).enqueue(50,account),new CommerceScheduler(db).enqueue(50,account)]);
  assert.equal(await db.noroDataCommerceJob.count({where:{accountId:account}}),4);
  await db.$disconnect();db=localTestDatabase();
  const executions=new Map<string,number>(); const observe=async(_account:string,store:string)=>{executions.set(store,(executions.get(store)??0)+1);await new Promise(r=>setTimeout(r,25));return{};};
  try {
    await Promise.all(Array.from({length:6},async()=>{const scheduler=new CommerceScheduler(db);while(await scheduler.processOne(observe,account)){};}));
    assert.equal(executions.size,4);assert.ok([...executions.values()].every(v=>v===1));
    assert.equal(await db.noroDataCommerceJob.count({where:{accountId:account,state:'SUCCEEDED'}}),4);
    assert.equal(await db.noroDataCommerceAttempt.count({where:{accountId:account,status:'SUCCEEDED'}}),4);
  }finally{await db.$disconnect();}
});
test('database lock prevents overlapping manual/scheduled observations across independent connections',opts,async()=>{
  const db=localTestDatabase();const other=localTestDatabase();const account=`lock-${randomUUID()}`;
  let release!:()=>void;let ready!:()=>void;const readyPromise=new Promise<void>(r=>{ready=r;});const hold=new Promise<void>(r=>{release=r;});
  try{
    const first=withStoreCrawlLock(db,account,'store',async()=>{ready();await hold;});await readyPromise;
    await assert.rejects(withStoreCrawlLock(other,account,'store',async()=>{}),/already running/);
    await withStoreCrawlLock(other,'different-tenant','store',async()=>{});
    release();await first;await withStoreCrawlLock(other,account,'store',async()=>{});
  }finally{release?.();await db.$disconnect();await other.$disconnect();}
});
test('retry/backoff bounded at five attempts; other stores continue; blocked access never retries',opts,async()=>{
  const db=localTestDatabase();const account=`retry-${randomUUID()}`;let now=new Date();const scheduler=new CommerceScheduler(db,()=>now);await seed(db,account,3);await scheduler.enqueue(50,account);
  const seen=new Map<string,number>();const observe=async(_account:string,id:string)=>{seen.set(id,(seen.get(id)??0)+1);if(id.endsWith('-0'))throw new Error('Transient failure');if(id.endsWith('-1'))throw new AccessBlocked();return{};};
  try{
    while(await scheduler.processOne(observe,account)){}
    assert.equal(seen.get(`${account}-2`),1);assert.equal(seen.get(`${account}-1`),1);
    for(let attempt=1;attempt<MAX_ATTEMPTS;attempt++){
      const retry=await db.noroDataCommerceJob.findFirstOrThrow({where:{accountId:account,storeId:`${account}-0`}});
      assert.equal(retry.dueAt.getTime()-now.getTime(),RETRY_DELAYS_MS[attempt-1]);
      assert.equal(await scheduler.processOne(observe,account),false);
      now=new Date(retry.dueAt);assert.equal(await scheduler.processOne(observe,account),true);
    }
    assert.equal(seen.get(`${account}-0`),5);assert.equal((await db.noroDataCommerceJob.findFirstOrThrow({where:{storeId:`${account}-0`}})).state,'FAILED');
    assert.equal((await db.noroDataCommerceJob.findFirstOrThrow({where:{storeId:`${account}-1`}})).state,'BLOCKED');
  }finally{await db.$disconnect();}
});
test('expired worker lease recovers after restart and stale lease cannot complete recovered work',opts,async()=>{
  let db=localTestDatabase();const account=`lease-${randomUUID()}`;let now=new Date();await seed(db,account);const scheduler=new CommerceScheduler(db,()=>now);await scheduler.enqueue(1,account);const abandoned=await scheduler.claim(account);assert.ok(abandoned);await db.$disconnect();
  db=localTestDatabase();now=new Date(now.getTime()+LEASE_MS+1);
  try{
    const recovered=await new CommerceScheduler(db,()=>now).claim(account);assert.ok(recovered);assert.notEqual(recovered.leaseToken,abandoned.leaseToken);assert.equal(recovered.attempts,2);
    const stale=await db.noroDataCommerceJob.updateMany({where:{id:abandoned.id,leaseToken:abandoned.leaseToken},data:{state:'SUCCEEDED'}});assert.equal(stale.count,0);
  }finally{await db.$disconnect();}
});
test('exhausted crashed jobs do not prevent other due stores from being processed',opts,async()=>{
  const db=localTestDatabase();const account=`exhausted-${randomUUID()}`;let now=new Date();const scheduler=new CommerceScheduler(db,()=>now);await seed(db,account,2);await scheduler.enqueue(50,account);
  try{
    const abandoned=await scheduler.claim(account);assert.ok(abandoned);await db.noroDataCommerceJob.update({where:{id:abandoned.id},data:{attempts:MAX_ATTEMPTS}});now=new Date(now.getTime()+LEASE_MS+1);
    let observed=0;assert.equal(await scheduler.processOne(async()=>{observed++;return{};},account),true);assert.equal(observed,1);
    assert.equal((await db.noroDataCommerceJob.findUniqueOrThrow({where:{id:abandoned.id}})).state,'FAILED');
  }finally{await db.$disconnect();}
});
