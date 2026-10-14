import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { CommerceRepository } from './repository';
import { StoreRegistry } from './registry';
import { localTestDatabase, testDatabaseUrl } from './test-database';
import { productSignals } from './signals';
import { monitoringSummary } from './monitoring';
import type { Catalog, Product, Completeness } from './types';
export function testCatalog(domain: string, price='10', seconds=0, coverage:Completeness='COMPLETE'):Catalog{
  const at=new Date(Date.UTC(2026,9,4,12,0,seconds)).toISOString();const id=randomUUID();const body=JSON.stringify({domain,price});
  return{domain,name:'Synthetic test-only catalog',url:`https://${domain}`,provider:'controlled-test-only',observedAt:at,complete:coverage==='COMPLETE',completeness:coverage,products:[{id:'p1',title:'Fixture only',handle:'one',description:'',category:'Shoes',vendor:'Fixture',url:`https://${domain}/products/one`,price,currency:'USD',collections:[],evidenceId:id}],evidence:[{id,url:`https://${domain}/catalog`,fetchedAt:at,sha256:createHash('sha256').update(body).digest('hex'),body,contentType:'application/json'}],pageHash:'same',homeEvidenceId:id,storeEvidenceId:id};
}
test('durable append-only observations/events, evidence linkage, replay, complete/partial safety and tenant isolation',{skip:!testDatabaseUrl},async()=>{
  const db=localTestDatabase();const account=`observation-${randomUUID()}`;const domain=`${account}.example`;const repo=new CommerceRepository(db);
  try{
    const first=await repo.ingest(account,testCatalog(domain));await repo.ingest(account,testCatalog(domain,'9',1));
    const store=await db.noroDataCommerceStore.findFirstOrThrow({where:{accountId:account}});assert.ok(store.domainEntityId);assert.equal(store.monitoringStatus,'PAUSED');
    assert.equal(await db.noroDataCommerceObservation.count({where:{accountId:account}}),4);
    const events=await db.noroDataCommerceChange.findMany({where:{accountId:account}});assert.equal(events.length,3);
    for(const event of events){
      const before=event.beforeObservationId?await db.noroDataCommerceObservation.findUniqueOrThrow({where:{id:event.beforeObservationId}}):undefined;
      const after=await db.noroDataCommerceObservation.findUniqueOrThrow({where:{id:event.afterObservationId}});
      assert.ok(productSignals(before?.value as unknown as Product|undefined,after.value as unknown as Product).includes(event.eventType as never));assert.equal(event.ruleVersion,'2');
      assert.equal(await db.noroDataCommerceEvidence.count({where:{accountId:account,id:{in:event.evidenceIds}}}),event.evidenceIds.length);
      await assert.rejects(db.noroDataCommerceChange.update({where:{id:event.id},data:{ruleVersion:'fake'}}));
    }
    const snapshot=await db.noroDataCommerceSnapshot.findFirstOrThrow({where:{accountId:account}});
    const raw=await db.noroDataCommerceEvidence.findFirstOrThrow({where:{accountId:account}});
    await assert.rejects(db.noroDataCommerceSnapshot.delete({where:{id:snapshot.id}}));
    await assert.rejects(db.noroDataCommerceEvidence.update({where:{id:raw.id},data:{body:'edited'}}));
    const observation=await db.noroDataCommerceObservation.findFirstOrThrow({where:{accountId:account}});
    await assert.rejects(db.noroDataCommerceObservation.update({where:{id:observation.id},data:{method:'edited'}}));
    await assert.rejects(db.noroDataCommerceObservation.delete({where:{id:observation.id}}));
    await assert.rejects(db.$executeRawUnsafe('TRUNCATE TABLE "NoroDataCommerceObservation" CASCADE'));
    await assert.rejects(db.noroDataCommerceObservation.create({data:{...observation,id:randomUUID(),accountId:'foreign'}}));
    assert.equal((await repo.ingest(account,testCatalog(domain,'10',0))).cached,true);
    for(const coverage of ['PARTIAL','BLOCKED','UNKNOWN'] as const){const missing=testCatalog(domain,'9',2+['PARTIAL','BLOCKED','UNKNOWN'].indexOf(coverage),coverage);missing.products=[];const result=await repo.ingest(account,missing);assert.ok(!result.changes.some(c=>c.kind==='removed_product'));assert.equal(await db.noroDataCommerceProduct.count({where:{accountId:account,active:true}}),1);}
    const foreign='foreign-'+randomUUID();assert.deepEqual(await repo.query(foreign,'observations',observation.entityId,new URLSearchParams()),[]);assert.deepEqual(await repo.query(foreign,'signals',undefined,new URLSearchParams()),[]);assert.equal(await repo.query(foreign,'stores',store.id,new URLSearchParams()),null);
    const summary=await monitoringSummary(db,account);assert.equal(summary.totalRegisteredStores,1);assert.equal(summary.signalsCreated,3);
    const registered=await new StoreRegistry(db).register(account,{domain:`http://WWW.${domain}/?q=1`,discovery_source:'new-import',discovered_at:'2026-10-01T00:00:00Z'},{platform:'shopify',provider:'fixture',method:'fixture',evidence:testCatalog(domain).evidence});assert.equal(registered.created,false);assert.equal(registered.activated,true);assert.equal(registered.store.monitoringStatus,'ACTIVE');assert.equal(registered.store.id,first.storeId);
  }finally{await db.$disconnect();}
});
test('discovery creates one empty registry entry with raw detection evidence and no fake observations',{skip:!testDatabaseUrl},async()=>{
  const db=localTestDatabase();const account=`registry-${randomUUID()}`;const domain=`${account}.example`;const registry=new StoreRegistry(db);const row={domain,discovery_source:'operator-import',discovered_at:'2026-10-01T00:00:00Z'};const detection={platform:'shopify' as const,provider:'shopify-storefront-public',method:'TEST_ONLY',evidence:testCatalog(domain).evidence};
  try{
    const results=await Promise.all([registry.register(account,row,detection),registry.register(account,{...row,domain:`https://www.${domain}/path`},detection)]);assert.equal(results.filter(r=>r.created).length,1);assert.equal(results[0].store.id,results[1].store.id);
    assert.equal(await db.noroDataCommerceObservation.count({where:{accountId:account}}),0);assert.equal(await db.noroDataCommerceSnapshot.count({where:{accountId:account}}),0);assert.equal(await db.noroDataCommerceDiscoveryEvidence.count({where:{accountId:account}}),1);
    const evidence=await db.noroDataCommerceDiscoveryEvidence.findFirstOrThrow({where:{accountId:account}});await assert.rejects(db.noroDataCommerceDiscoveryEvidence.delete({where:{id:evidence.id}}));
  }finally{await db.$disconnect();}
});
test('two accounts share public Domain identity while stores and discovery evidence remain isolated',{skip:!testDatabaseUrl},async()=>{
  const db=localTestDatabase();const token=randomUUID();const accounts=[`tenant-one-${token}`,`tenant-two-${token}`];const domain=`shared-${token}.example`;
  try{
    const registry=new StoreRegistry(db);const detection={platform:'shopify' as const,provider:'shopify-storefront-public',method:'TEST_ONLY',evidence:testCatalog(domain).evidence};
    const rows=await Promise.all(accounts.map(account=>registry.register(account,{domain,discovery_source:'private-operator-source',discovered_at:'2026-10-01T00:00:00Z'},detection)));
    assert.notEqual(rows[0].store.id,rows[1].store.id);assert.equal(rows[0].store.domainEntityId,rows[1].store.domainEntityId);
    const entity=await db.noroDataEntity.findUniqueOrThrow({where:{id:rows[0].store.domainEntityId!}});
    assert.ok(accounts.every(account=>!entity.attributes.includes(account)));assert.ok(!entity.attributes.includes('private-operator-source'));assert.equal(entity.storagePolicy,'reusable_attributed');
    const repo=new CommerceRepository(db);assert.equal(await repo.query(accounts[0],'stores',rows[1].store.id,new URLSearchParams()),null);
    const foreign=await db.noroDataCommerceDiscoveryEvidence.findFirstOrThrow({where:{accountId:accounts[1]}});assert.equal(await repo.query(accounts[0],'discovery-evidence',foreign.id,new URLSearchParams()),null);
  }finally{await db.$disconnect();}
});
