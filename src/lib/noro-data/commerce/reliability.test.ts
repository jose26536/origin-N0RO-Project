import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CommerceRepository } from './repository';
import { withStoreCrawlLock,CommerceScheduler } from './scheduler';
import { fenceCrawl } from './crawl-lease';
import { stageCatalog,splitEvidenceBody } from './ingest-batches';
import { localTestDatabase, testDatabaseUrl } from './test-database';
import { detectPublicTechnology } from './detectors';
import { productSignals } from './signals';
import { attachCatalogIdentity } from './catalog-identity';
import type { Catalog, Evidence } from './types';
import { PrismaClient } from '@prisma/client';
import { commerceFailure } from './failures';
import { PublicReader } from './public-fetch';
import { publicProductPages,parsePublicProducts,PublicJsonProvider } from './public-json';
import { ShopifyProviderChain } from './provider-chain';
const opts = {skip:!testDatabaseUrl};
function fixture(account:string,count:number,time=0):Catalog {
 const id=`${account}-${time}`;return{domain:`${account}.example`,name:'TEST ONLY',url:`https://${account}.example`,provider:'TEST_ONLY',observedAt:new Date(Date.UTC(2026,9,6,1,0,time)).toISOString(),complete:true,completeness:'COMPLETE',pageHash:'test',evidence:[{id,url:'https://fixture.example/products.json',fetchedAt:new Date().toISOString(),body:'Synthetic fixture only',sha256:'fixture',contentType:'application/json'}],products:Array.from({length:count},(_,i)=>({id:String(i),title:`Fixture ${i}`,handle:String(i),description:'',category:'fixture',vendor:'',url:null,price:'10',currency:'MAD',collections:[],evidenceId:id}))};
}
test('network callback holds no transaction or checked-out database connection',async()=>{
 let calls=0;const db={$executeRaw:async()=>{calls++;return 1;},$transaction:()=>{throw new Error('Network must not hold a transaction');}};
 await withStoreCrawlLock(db as never,'tenant','store',async()=>{assert.equal(calls,1);await new Promise(r=>setTimeout(r,10));});assert.equal(calls,2);
});
test('bounded staging retries are idempotent and reject conflicting batch payloads',opts,async()=>{
 const db=localTestDatabase();const account=`batches-${randomUUID()}`;const c=fixture(account,5000);
 try {const first=await stageCatalog(db,account,'store',c);assert.equal(first.batches,50);assert.deepEqual(await stageCatalog(db,account,'store',c),first);assert.equal(await db.noroDataCommerceIngestBatch.count({where:{accountId:account}}),50);c.products[0].price='99';await assert.rejects(stageCatalog(db,account,'store',c),/Conflicting/);assert.equal(await db.noroDataCommerceSnapshot.count({where:{accountId:account}}),0);}
 finally{await db.$disconnect();}
});
test('100, 500, 1000 and 5000 product catalogs publish atomically; incomplete crawls cannot retire products',opts,async()=>{
 const db=localTestDatabase();const account=`large-${randomUUID()}`;const repo=new CommerceRepository(db);
 try{for(const[count,time]of [[100,0],[500,1],[1000,2],[5000,3]]){const c=fixture(account,count,time);const result=await repo.ingest(account,c);assert.equal(result.products,count);assert.equal(await db.noroDataCommerceProduct.count({where:{accountId:account,active:true}}),count);assert.equal((await repo.ingest(account,c)).cached,true);}
 const partial=fixture(account,1,4);partial.complete=false;partial.completeness='PARTIAL';await repo.ingest(account,partial);assert.equal(await db.noroDataCommerceProduct.count({where:{accountId:account,active:true}}),5000);
 const broken=fixture(account,5000,5);broken.evidence[0].id=fixture(account,100,0).evidence[0].id;broken.products.forEach(p=>p.evidenceId=broken.evidence[0].id);await assert.rejects(repo.ingest(account,broken));assert.equal(await db.noroDataCommerceSnapshot.count({where:{accountId:account}}),5);assert.equal(await db.noroDataCommerceProduct.count({where:{accountId:account,active:true}}),5000);
 }finally{await db.$disconnect();}
});
test('expired lease fences persistence and another tenant has independent ownership',opts,async()=>{
 const db=localTestDatabase();const account=`fence-${randomUUID()}`;
 try{await withStoreCrawlLock(db,account,'store',async()=>{await db.noroDataCommerceCrawlLease.updateMany({where:{accountId:account},data:{expiresAt:new Date(0)}});await assert.rejects(db.$transaction(tx=>fenceCrawl(tx,account,'store')),/lost crawl lease/);await withStoreCrawlLock(db,`${account}-other`,'store',async()=>{});});}
 finally{await db.$disconnect();}
});
test('currency evidence is explicit; absent and conflicting evidence never default',()=>{
 const e=(body:string):Evidence=>({id:'e',url:'https://shop.example',body,contentType:'text/html',sha256:'x',fetchedAt:new Date().toISOString()});
 assert.deepEqual(detectPublicTechnology([e('<html><script>ShopifyAnalytics.meta.currency="MAD";</script></html>')]).filter(d=>d.kind==='currency').map(d=>d.value),['MAD']);
 assert.deepEqual(detectPublicTechnology([e('<html><script type="application/ld+json">{"@type":"Offer","priceCurrency":"EGP"}</script></html>')]).filter(d=>d.kind==='currency').map(d=>d.value),['EGP']);
 assert.equal(detectPublicTechnology([e('<html></html>')]).filter(d=>d.kind==='currency').length,0);
 const conflicting=detectPublicTechnology([e('<html><script>Shopify.currency="MAD";ShopifyAnalytics.meta.currency="EUR";</script></html>')]).filter(d=>d.kind==='currency');assert.equal(conflicting.length,2);assert.ok(conflicting.every(d=>d.evidence.evidenceId==='e'));
});
test('baseline products differ from newly observed products and currencies are never compared',()=>{
 const p=fixture('fixture',1).products[0];assert.deepEqual(productSignals(undefined,p),['FIRST_OBSERVED_PRODUCT']);assert.deepEqual(productSignals(undefined,p,true),['NEW_PRODUCT']);assert.deepEqual(productSignals(p,{...p,price:'1',currency:'USD'}),[]);
});
test('primary-domain aliases require matching public Shopify evidence, never matching names',()=>{
 const c=fixture('shop',1);c.domain='shop.example';c.homeEvidenceId='home';c.storeEvidenceId='api';c.provider='shopify-storefront-public';c.evidence=[{id:'home',url:'https://requested.example',body:'<script>Shopify.shop="one.myshopify.com";</script>',contentType:'text/html',sha256:'x',fetchedAt:new Date().toISOString()},{id:'api',url:'https://one.myshopify.com/api/graphql.json',body:JSON.stringify({data:{shop:{primaryDomain:{url:'https://shop.example'}}}}),contentType:'application/json',sha256:'x',fetchedAt:new Date().toISOString()}];
 assert.equal(attachCatalogIdentity('https://requested.example',c).identity?.canonicalDomain,'shop.example');c.evidence[0].body='<script type="application/json">{"shop":"one.myshopify.com"}</script>';assert.equal(attachCatalogIdentity('https://requested.example',c).identity?.canonicalDomain,'shop.example');c.evidence[1].url='https://unrelated.myshopify.com/api/graphql.json';assert.throws(()=>attachCatalogIdentity('https://requested.example',c),/Unproven/);
});
test('evidence fragments preserve Unicode exactly across batch boundaries',()=>{
 const body='a'.repeat(119999)+'😀'+'漢字'.repeat(120000);const parts=splitEvidenceBody(body);assert.equal(parts.join(''),body);assert.ok(parts.every(p=>Buffer.byteLength(p)<512000));
});
test('single-connection pool remains usable inside the network callback',opts,async()=>{
 const url=new URL(testDatabaseUrl!);url.searchParams.set('connection_limit','1');url.searchParams.set('pool_timeout','1');const db=new PrismaClient({datasources:{db:{url:url.href}}});
 try{await withStoreCrawlLock(db,`pool-${randomUUID()}`,'store',async()=>{assert.equal((await db.$queryRaw<{one:number}[]>`SELECT 1::int AS one`)[0].one,1);});}finally{await db.$disconnect();}
});
test('new products reference the prior complete baseline and first observations use the separate event type',opts,async()=>{
 const db=localTestDatabase();const account=`new-${randomUUID()}`;const repo=new CommerceRepository(db);
 try{await repo.ingest(account,fixture(account,1,0));await repo.ingest(account,fixture(account,2,1));const events=await db.noroDataCommerceChange.findMany({where:{accountId:account}});assert.equal(events.filter(e=>e.eventType==='FIRST_OBSERVED_PRODUCT').length,1);const fresh=events.find(e=>e.eventType==='NEW_PRODUCT');assert.ok(fresh?.beforeObservationId);assert.equal(fresh.ruleVersion,'2');const baseline=await db.noroDataCommerceObservation.findUniqueOrThrow({where:{id:fresh.beforeObservationId}});assert.equal(baseline.entityType,'store');assert.equal(baseline.completeness,'COMPLETE');}
 finally{await db.$disconnect();}
});
test('expired RUNNING jobs are reconciled without retrying forever or modifying observations',opts,async()=>{
 const db=localTestDatabase();const account=`reconcile-${randomUUID()}`;
 try{const result=await new CommerceRepository(db).ingest(account,fixture(account,1));await db.noroDataCommerceStore.update({where:{id:result.storeId},data:{monitoringStatus:'ACTIVE',nextCrawlAt:new Date(0)}});const scheduler=new CommerceScheduler(db);await scheduler.enqueue(1,account);const job=await scheduler.claim(account);assert.ok(job);await db.noroDataCommerceJob.update({where:{id:job.id},data:{leaseUntil:new Date(0)}});assert.equal(await scheduler.reconcile(account),1);assert.equal(await db.noroDataCommerceJob.count({where:{accountId:account,state:'RUNNING'}}),0);assert.equal(await db.noroDataCommerceObservation.count({where:{accountId:account}}),2);}
 finally{await db.$disconnect();}
});
test('currency failures are explicit non-retryable states; transient failures remain bounded',()=>{
 assert.deepEqual(commerceFailure(new Error('CURRENCY_CONFLICT')),{code:'CURRENCY_CONFLICT',retryable:false});assert.deepEqual(commerceFailure(new Error('CURRENCY_UNAVAILABLE')),{code:'CURRENCY_UNAVAILABLE',retryable:false});assert.equal(commerceFailure(new Error('network timeout')).retryable,true);assert.equal(commerceFailure(new Error('Public HTTP 404')).retryable,false);assert.equal(commerceFailure(new SyntaxError('Unexpected token')).retryable,false);
});
test('oversized first JSON page retries smaller pages without raising byte limits',async()=>{
 const requests:number[]=[];const p={id:1,title:'Fixture',handle:'one',variants:[{id:2,title:'Default',price:'10'}]};
 const fetcher=(async(input:string|URL|Request)=>{const size=Number(new URL(String(input)).searchParams.get('limit'));requests.push(size);return new Response(JSON.stringify({products:size===250?Array.from({length:250},(_,i)=>({...p,id:i+1,title:'x'.repeat(100)})):[p]}),{headers:{'content-type':'application/json'}});}) as typeof fetch;
 const reader=new PublicReader(fetcher,async()=>{}, {assert:async()=>{},evidence:()=>[]},0,1000,10000);
 const result=await publicProductPages(reader,'https://fixture.example');assert.deepEqual(requests,[250,100]);assert.equal(result.rows.length,1);assert.equal(result.pageSize,100);assert.ok(reader.allEvidence().some(e=>e.responseCompleteness==='PARTIAL'&&e.byteSize===1000));
});
test('an empty public API response cannot claim complete catalog visibility or product removal',async()=>{
 const c=fixture('fixture',0);c.homeEvidenceId=c.evidence[0].id;c.evidence[0].url='https://fixture.example';
 const reader=new PublicReader((async()=>new Response('Not found',{status:404})) as typeof fetch,async()=>{}, {assert:async()=>{},evidence:()=>[]},0);
 const chain=new ShopifyProviderChain({crawl:async()=>c},{crawl:async()=>{throw new Error('Unavailable');}},reader);
 const result=await chain.crawl('https://fixture.example');assert.equal(result.complete,false);assert.equal(result.completeness,'UNKNOWN');
});

test('unconfirmed currency retains catalog identity and raw values but no normalized monetary facts',async()=>{
 const document=JSON.stringify({products:[{id:1,title:'Actual fixture',handle:'one',variants:[{id:2,title:'Default',price:'17.99',compare_at_price:'20',available:true}]}]});
 const p=parsePublicProducts(document,'https://fixture.example','raw',null)[0];assert.equal(p.title,'Actual fixture');assert.equal(p.price,null);assert.equal(p.currency,null);assert.equal(p.variants?.[0].compareAtPrice,null);assert.equal(p.available,true);
 for(const [config,status]of [['','CURRENCY_UNAVAILABLE'],['Shopify.currency="MAD";ShopifyAnalytics.meta.currency="EUR";','CURRENCY_CONFLICT']] as const){
  const reader=new PublicReader((async(input:string|URL|Request)=>{const u=new URL(String(input));if(u.pathname==='/')return new Response(`<html><script>Shopify.shop="fixture.myshopify.com";${config}</script></html>`,{headers:{'content-type':'text/html'}});if(u.pathname==='/products.json')return Response.json(JSON.parse(document));if(u.pathname==='/collections.json')return Response.json({collections:[]});if(u.pathname==='/sitemap.xml')return new Response('<urlset><url><loc>https://fixture.example/products/one</loc></url></urlset>');return new Response('',{status:404});})as typeof fetch,async()=>{},{assert:async()=>{},evidence:()=>[]},0);
  const c=await new PublicJsonProvider(reader).crawl('https://fixture.example');assert.equal(c.currencyResolution?.status,status);assert.equal(c.products[0].currencyStatus,status);assert.equal(c.products[0].price,null);assert.equal(c.complete,true);assert.ok(c.currencyResolution?.evidenceIds.every(id=>c.evidence.some(e=>e.id===id)));assert.ok(c.evidence.some(e=>e.body.includes('17.99')));
  assert.deepEqual(productSignals({...c.products[0],price:'20',currency:'MAD'},c.products[0]),[]);assert.deepEqual(productSignals(c.products[0],{...c.products[0],price:'17.99',currency:'MAD'}),[]);
 }
});
test('unpriced catalogs publish and search safely; paired units and unavailable prices never create price events',opts,async()=>{
 const db=localTestDatabase();const account=`unpriced-${randomUUID()}`;const repo=new CommerceRepository(db);
 try{
  const first=fixture(account,1);Object.assign(first.products[0],{price:null,currency:null,currencyStatus:'CURRENCY_UNAVAILABLE'});const result=await repo.ingest(account,first);const rows=await repo.query(account,'products',undefined,new URLSearchParams());assert.equal(rows.length,1);assert.equal(rows[0].price,null);assert.equal((await repo.query(account,'products',undefined,new URLSearchParams('currency=MAD&minPrice=1'))).length,0);
  await repo.ingest(account,fixture(account,1,1));const events=await db.noroDataCommerceChange.findMany({where:{accountId:account}});assert.equal(events.filter(e=>e.eventType.startsWith('PRICE_')).length,0);assert.equal(events.filter(e=>e.eventType==='FIRST_OBSERVED_PRODUCT').length,1);
  const wrong=fixture(account,1,2);wrong.products[0].currency=null;await assert.rejects(repo.ingest(account,wrong),/monetary observation pair/);
  await assert.rejects(db.$executeRaw`UPDATE "NoroDataCommerceProduct" SET "currency"=NULL WHERE "accountId"=${account} AND "price" IS NOT NULL`);
  assert.equal(await db.noroDataCommerceObservation.count({where:{accountId:account,entityType:'product'}}),2);
 }finally{await db.$disconnect();}
});

test('missing catalog route can retain public collection products but never proves full-store completeness',async()=>{
 const document={products:[{id:1,title:'Fixture',handle:'one',variants:[{id:2,title:'Default',price:'10'}]}]};let alternateCalls=0;
 function reader(status:number){return new PublicReader((async(input:string|URL|Request)=>{const u=new URL(String(input));if(u.pathname==='/')return new Response('<html><script>Shopify.shop="fixture.myshopify.com";Shopify.currency="MAD";</script></html>',{headers:{'content-type':'text/html'}});if(u.pathname==='/products.json')return new Response('',{status});if(u.pathname==='/collections/all/products.json'){alternateCalls++;return Response.json(document);}if(u.pathname==='/collections.json')return Response.json({collections:[]});if(u.pathname==='/sitemap.xml')return new Response('<urlset><url><loc>https://fixture.example/products/one</loc></url></urlset>');return new Response('',{status:404});})as typeof fetch,async()=>{},{assert:async()=>{},evidence:()=>[]},0);}
 const c=await new PublicJsonProvider(reader(404)).crawl('https://fixture.example');assert.equal(c.products.length,1);assert.equal(c.completeness,'PARTIAL');assert.equal(c.complete,false);assert.ok(c.evidence.some(e=>e.status===404));assert.ok(c.evidence.some(e=>e.id===c.products[0].evidenceId&&e.url.includes('/collections/all/')));
 const before=fixture('fixture',2);assert.ok(!((await import('./changes')).detectChanges(before,c)).some(e=>e.kind==='removed_product'));assert.equal(alternateCalls,1);
 await assert.rejects(new PublicJsonProvider(reader(403)).crawl('https://fixture.example'));assert.equal(alternateCalls,1,'Access denial never retries an alternate public surface');
});

test('www homepage aliases do not move the bare-domain catalog; access denial never switches origins',async()=>{
 const calls:string[]=[];const document={products:[{id:1,title:'Fixture',handle:'one',variants:[{id:2,title:'Default',price:'10'}]}]};
 function reader(status:number){return new PublicReader((async(input:string|URL|Request)=>{const u=new URL(String(input));calls.push(u.href);if(u.hostname==='fixture.example'&&u.pathname==='/')return new Response('',{status:301,headers:{location:'https://www.fixture.example/'}});if(u.pathname==='/')return new Response('<html><script>Shopify.shop="fixture.myshopify.com";</script></html>',{headers:{'content-type':'text/html'}});if(u.hostname.startsWith('www.'))return new Response('',{status});if(u.pathname==='/products.json')return Response.json(document);if(u.pathname==='/meta.json')return Response.json({currency:'MAD'});if(u.pathname==='/collections.json')return Response.json({collections:[]});if(u.pathname==='/sitemap.xml')return new Response('<urlset><url><loc>https://fixture.example/products/one</loc></url></urlset>');return new Response('',{status:404});})as typeof fetch,async()=>{},{assert:async()=>{},evidence:()=>[]},0);}
 const c=await new PublicJsonProvider(reader(404)).crawl('https://fixture.example');assert.equal(c.products[0].price,'10');assert.equal(c.products[0].currency,'MAD');assert.equal(c.domain,'fixture.example');assert.equal(c.products[0].url,'https://fixture.example/products/one');assert.ok(c.evidence.some(e=>e.status===301));assert.ok(c.evidence.some(e=>e.id===c.products[0].evidenceId&&new URL(e.url).hostname==='fixture.example'));assert.ok(c.currencyResolution?.evidenceIds.every(id=>c.evidence.some(e=>e.id===id)));
 calls.length=0;await assert.rejects(new PublicJsonProvider(reader(403)).crawl('https://fixture.example'));assert.ok(!calls.some(u=>u.startsWith('https://fixture.example/products.json')));
});
