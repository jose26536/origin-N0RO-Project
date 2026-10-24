// Explicit local-only real-public-data proof; no production account or credentials are used.
import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
import { StoreRegistry } from '../src/lib/noro-data/commerce/registry';
import { parseDiscovery, ShopifyImportDetection } from '../src/lib/noro-data/commerce/discovery';
import { ShopifyProvider } from '../src/lib/noro-data/commerce/shopify';
import { CommerceScheduler } from '../src/lib/noro-data/commerce/scheduler';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
async function main() {
  const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;const source=process.argv[2];
  if(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname)||!source)throw new Error('Explicit isolated loopback database and public input store required');
  const db=new PrismaClient({datasources:{db:{url}}});const account='local-import-monitoring-proof';
  try{
    const [row]=parseDiscovery(JSON.stringify({domain:source,discovery_source:'operator-manual-local-proof',discovered_at:new Date().toISOString()}),'manual');
    const detection=await new ShopifyImportDetection().detect(row.domain);
    const registered=await new StoreRegistry(db).register(account,row,detection);
    assert.equal(registered.created,true);assert.equal(await db.noroDataCommerceObservation.count({where:{accountId:account}}),0);
    const provider=new ShopifyProvider();const repo=new CommerceRepository(db);const scheduler=new CommerceScheduler(db);
    assert.equal(await scheduler.enqueue(1,account),1);
    await scheduler.processOne(async(accountId,storeId,input)=>{const catalog=await provider.crawl(input,true);const result=await repo.ingest(accountId,catalog);assert.equal(result.storeId,storeId);return result;},account);
    const job=await db.noroDataCommerceJob.findFirstOrThrow({where:{accountId:account}});assert.equal(job.state,'SUCCEEDED');
    const store=await db.noroDataCommerceStore.findFirstOrThrow({where:{accountId:account}});const attempt=await db.noroDataCommerceAttempt.findFirstOrThrow({where:{accountId:account}});
    const products=await db.noroDataCommerceProduct.count({where:{accountId:account,active:true}});assert.ok(products>0);assert.equal(attempt.completeness,'COMPLETE');
    console.log(JSON.stringify({proof:'REAL_MANUAL_IMPORT_TO_DURABLE_SCHEDULER_TO_PUBLIC_OBSERVATIONS',source,localOnly:true,productionAccess:false,registeredStores:1,discoveryEvidenceCount:await db.noroDataCommerceDiscoveryEvidence.count({where:{accountId:account}}),domainEntityLinked:!!store.domainEntityId,jobState:job.state,crawlCompleteness:attempt.completeness,products,observations:await db.noroDataCommerceObservation.count({where:{accountId:account}}),signals:await db.noroDataCommerceChange.count({where:{accountId:account}}),nextCrawlAt:store.nextCrawlAt,intervalSeconds:store.crawlInterval},null,2));
  }finally{await db.$disconnect();}
}
main().catch(()=>{console.error('Local monitoring proof failed; no production accessed');process.exitCode=1;});
