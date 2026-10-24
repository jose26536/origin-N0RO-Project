import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { runPhase1dSyntheticScale } from './phase1d-scale';
import { localTestDatabase, testDatabaseUrl } from './test-database';
import { CommerceScheduler } from './scheduler';
import { commerceId } from './identity';
import { productSignals } from './signals';
import { detectChanges } from './changes';
import { percentile, storefrontProof, exclusion } from '../../../../scripts/noro-commerce-phase1d-benchmark';
test('verification gate requires commerce signal and excludes explicit parked pages',()=>{
 assert.equal(storefrontProof('<a href="/products/real-item">Buy</a>'),true);
 assert.equal(storefrontProof('<p>Shopify</p>'),false);
 assert.equal(exclusion('<h1>This domain is for sale</h1>'),'PARKED_DOMAIN');
 assert.equal(percentile([1,2,3,4,100],.99),100);
});
test('SYNTHETIC 500-store persisted concurrent observations: no duplicates, isolation, storage and percentiles',{skip:!testDatabaseUrl,timeout:180000},async()=>{
 const result=await runPhase1dSyntheticScale(testDatabaseUrl!);
 await writeFile('docs/noro-commerce-phase1d-synthetic-results.json',JSON.stringify(result,null,2));
 assert.equal(result.stores,500);assert.equal(result.pass,true,JSON.stringify(result));assert.equal(result.observationsInserted,1000);assert.equal(result.eventsInserted,500);assert.ok(result.databaseGrowthBytes>=0);assert.ok(result.p99OrchestrationMs>=result.p95OrchestrationMs);
});
test('SYNTHETIC 500 queued stores survive restart and expired worker lease',{skip:!testDatabaseUrl,timeout:180000},async()=>{
 let db=localTestDatabase();const accountId=`phase1d-crash-${randomUUID()}`;const now=new Date();
 await db.noroDataCommerceStore.createMany({data:Array.from({length:500},(_,i)=>({id:commerceId(accountId,String(i)),accountId,domain:`${i}.crash.example`,canonicalDomain:`${i}.crash.example`,name:'SYNTHETIC',sourceUrl:`https://${i}.crash.example`,current:{},updatedAt:now,nextCrawlAt:new Date(0)}))});
 await Promise.all([new CommerceScheduler(db).enqueue(500,accountId),new CommerceScheduler(db).enqueue(500,accountId)]);
 assert.equal(await db.noroDataCommerceJob.count({where:{accountId}}),500);
 const lost=await new CommerceScheduler(db).claim(accountId);assert.ok(lost);
 await db.noroDataCommerceJob.update({where:{id:lost.id},data:{leaseUntil:new Date(0)}});await db.$disconnect();db=localTestDatabase();
 try{const seen=new Set<string>();await Promise.all(Array.from({length:8},async()=>{const worker=new CommerceScheduler(db);while(await worker.processOne(async(account,id)=>{assert.equal(account,accountId);assert.equal(seen.has(id),false);seen.add(id);return{completeness:'COMPLETE'};},accountId)){};}));assert.equal(seen.size,500);assert.equal(await db.noroDataCommerceJob.count({where:{accountId,state:'SUCCEEDED'}}),500);}finally{await db.$disconnect();}
});
test('SYNTHETIC 500 change comparisons reproduce price drops; incomplete absence never removes',()=>{
 for(let i=0;i<500;i++){const product={id:String(i),title:'Fixture',handle:'fixture',description:'',category:'',vendor:'',url:null,price:'10',currency:'MAD',collections:[],evidenceId:'fixture'};
 assert.deepEqual(productSignals(product,{...product,price:'9'}),['PRICE_CHANGE','PRICE_DROP']);
 const before={domain:'fixture.example',name:'Fixture',url:'https://fixture.example',provider:'fixture',observedAt:new Date().toISOString(),complete:true,products:[product],evidence:[],pageHash:'fixture'};
 assert.equal(detectChanges(before,{...before,products:[],complete:false,completeness:'BLOCKED'}).some(c=>c.kind==='removed_product'),false);}
});
