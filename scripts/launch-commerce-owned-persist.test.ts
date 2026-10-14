import test from 'node:test';
import assert from 'node:assert/strict';
import {persistOwnedBundle,type PublicationGate} from './launch-commerce-owned-persist';
import {ownedTables,type Bundle} from './launch-commerce-owned-transform';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
function fixture(){const b=Object.fromEntries(ownedTables.map(t=>[t,[]])) as Bundle;b.store=[{id:'fixture-store',accountId:'acct_fixture',domain:'fixture.invalid',current:{},monitoringStatus:'PAUSED',crawlStatus:'IDLE'}];b.product=Array.from({length:101},(_,i)=>({id:'fixture-product-'+i,accountId:'acct_fixture',storeId:'fixture-store',sourceId:String(i),current:{}}));return b;}
const gate:PublicationGate={accountId:'acct_fixture',proofReference:'TEST_ONLY_AUTH',schemaChecksum:'TEST_ONLY_SCHEMA',backupReference:'TEST_ONLY_BACKUP',verifyAuthenticatedDestination:async()=>true,verifySchemaAndBackup:async()=>true};
function database(){
 const state:Record<string,Map<string,any>>={};let failAfter=-1,writes=0,transactions=0;
 const names=['Store','Product','Snapshot','Evidence','DiscoveryEvidence','Observation','Change','Assessment','StoreAlias','Signal'];
 const db:any={noroDataEntity:{findUnique:async()=>null},$executeRaw:async()=>0};
 for(const name of names){const model='noroDataCommerce'+name,rows=state[model]=new Map();db[model]={
  findUnique:async(q:any)=>rows.get(q.where.id??q.where.signalId)??null,
  findFirst:async(q:any)=>[...rows.values()].find(r=>r.accountId===q.where.accountId&&q.where.OR.some((condition:any)=>Object.entries(condition).every(([k,v])=>r[k]===v)))??null,
  create:async(q:any)=>{if(failAfter===writes++)throw Error('TEST_ONLY injected transient failure');rows.set(q.data.id??q.data.signalId,JSON.parse(JSON.stringify(q.data)));return q.data;},
  count:async(q:any)=>[...rows.values()].filter(r=>r.accountId===q.where.accountId&&r.storeId===q.where.storeId).length,
  update:async(q:any)=>{const prior=rows.get(q.where.id);rows.set(q.where.id,{...prior,...q.data});return rows.get(q.where.id);},
 };}
 db.$transaction=async(fn:any)=>{transactions++;const before=structuredClone(state);try{return await fn(db);}catch(error){for(const key of Object.keys(state)){state[key].clear();for(const [id,row] of before[key])state[key].set(id,row);}throw error;}};
 return {db,state,setFail:(n:number)=>failAfter=n,transactions:()=>transactions};
}
test('authenticated destination/schema/backup gates are mandatory before any write',async()=>{const x=database(),b=fixture();await assert.rejects(persistOwnedBundle(x.db,b,digest(b),{...gate,verifyAuthenticatedDestination:async()=>false}),/not proven/);assert.equal(x.state.noroDataCommerceStore.size,0);});
test('bounded batches publish only after count reconciliation and replay is idempotent',async()=>{const x=database(),b=fixture(),hash=digest(b);const first=await persistOwnedBundle(x.db,b,hash,gate);assert.equal(first.inserted,102);assert.equal(x.transactions(),3);assert.equal(x.state.noroDataCommerceStore.get('fixture-store').current.publicationState,'VERIFIED');const second=await persistOwnedBundle(x.db,b,hash,gate);assert.equal(second.inserted,0);assert.equal(second.duplicates,102);});
test('failed batch remains invisible and retry resumes without duplicated rows',async()=>{const x=database(),b=fixture();x.setFail(60);await assert.rejects(persistOwnedBundle(x.db,b,digest(b),gate),/transient/);assert.equal(x.state.noroDataCommerceStore.get('fixture-store').current.publicationState,'IMPORTING');assert.equal(x.state.noroDataCommerceProduct.size,50);x.setFail(-1);const next=await persistOwnedBundle(x.db,b,digest(b),gate);assert.equal(next.state,'VERIFIED');assert.equal(x.state.noroDataCommerceProduct.size,101);});
test('conflicting existing customer data is never overwritten',async()=>{const x=database(),b=fixture();x.state.noroDataCommerceStore.set('prior',{id:'prior',accountId:'acct_fixture',domain:'fixture.invalid',current:{}});await assert.rejects(persistOwnedBundle(x.db,b,digest(b),gate),/no overwrite/);assert.equal(x.state.noroDataCommerceProduct.size,0);});
test('canonical shared graph absent blocks writes',async()=>{const x=database(),b=fixture();b.store[0].domainEntityId='unproven-public-domain';await assert.rejects(persistOwnedBundle(x.db,b,digest(b),gate),/independently published/);assert.equal(x.state.noroDataCommerceStore.size,0);});
test('cross-account or tampered package rejected',async()=>{const x=database(),b=fixture();await assert.rejects(persistOwnedBundle(x.db,b,'tampered',gate),/hash mismatch/);await assert.rejects(persistOwnedBundle(x.db,b,digest(b),{...gate,accountId:'acct_other'}),/Destination/);});
