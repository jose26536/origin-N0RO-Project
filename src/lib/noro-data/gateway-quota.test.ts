import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from './store';
import { entitleTestAccount } from './test-helpers/launch-entitlement';
import { launchUsage, launchQuotaContext, withLaunchQuota, consumeLaunchQuota } from './launch-quota';
import { createGateway } from './gateway';
import { ProviderRouter } from './router';
import { createPaidSimProvider } from './providers/paid-sim';
import { activeLaunchContract } from './billing-repository';

async function customer() {
 const store=createMemoryStore(), account=await store.createAccount('quota-fixture@example.com');
 await entitleTestAccount(store,account.id);
 const key=await store.issueKey(account.id,'fixture',['*']);
 return {store,account,gateway:createGateway({store,router:new ProviderRouter([createPaidSimProvider()])}),apiKey:key.plaintextOnce!};
}
test('rejected funding, costly requests and failed providers preserve API allowance and credits',async()=>{
 const f=await customer();
 const failed=await f.gateway.handle({apiKey:f.apiKey,category:'sim',action:'paid',input:{fail:true}});assert.equal(failed.ok,false);
 assert.equal((await launchUsage(f.store,f.account.id,'api')).used,0);assert.equal((await f.store.getAccount(f.account.id))!.creditBalance,500);
 const costly=await f.gateway.handle({apiKey:f.apiKey,category:'sim',action:'paid',input:{forceCostUsd:1000}});assert.equal(costly.ok,false);
 assert.equal((await launchUsage(f.store,f.account.id,'api')).used,0);
 await f.store.forceCreditBalance(f.account.id,0);
 const unfunded=await f.gateway.handle({apiKey:f.apiKey,category:'sim',action:'paid',input:{}});assert.equal(unfunded.ok,false);
 assert.equal((await launchUsage(f.store,f.account.id,'api')).used,0);
});
test('contact estimates never spend allowance, including after the execution allowance is exhausted',async()=>{
 const f=await customer();const quota=await launchQuotaContext(f.account.id,'api');
 const input={apiKey:f.apiKey,category:'contacts',action:'enrich',input:{}};
 assert.equal((await f.gateway.handle(input)).ok,true);assert.equal((await launchUsage(f.store,f.account.id,'api')).used,0);
 await f.store.adjustQuota(quota.bucket,quota.limit,quota.limit);
 assert.equal((await f.gateway.handle(input)).ok,true);assert.equal((await launchUsage(f.store,f.account.id,'api')).used,quota.limit);
});
test('completed API requests consume one allowance; idempotent replay consumes none',async()=>{
 const f=await customer();const input={apiKey:f.apiKey,category:'sim',action:'paid',input:{},idempotencyKey:'quota-replay'};
 assert.equal((await f.gateway.handle(input)).ok,true);assert.equal((await f.gateway.handle(input)).ok,true);
 assert.equal((await launchUsage(f.store,f.account.id,'api')).used,1);
});
test('cached success cannot bypass expiration of the product trial',async(t)=>{
 const f=await customer(),input={apiKey:f.apiKey,category:'sim',action:'paid',input:{},idempotencyKey:'expired-replay'};
 assert.equal((await f.gateway.handle(input)).ok,true);
 const contract=await activeLaunchContract(f.account.id,'api');assert.ok(contract?.trialEnd);
 t.mock.method(Date,'now',()=>contract.trialEnd!*1000+1);
 assert.equal((await f.gateway.handle(input)).ok,false);
});
test('quota reservation refunds throws and failed results, never permits concurrent overspend or invalid consumption',async()=>{
 const store=createMemoryStore(), context={bucket:'quota-atomic-fixture',limit:2};
 await assert.rejects(withLaunchQuota(store,context,async()=>{throw Error('fixture_provider_failure')}));
 assert.equal(await store.quotaUsed(context.bucket),0);
 await withLaunchQuota(store,context,async()=>({ok:false}));assert.equal(await store.quotaUsed(context.bucket),0);
 const results=await Promise.all(Array.from({length:20},()=>withLaunchQuota(store,context,async()=>({ok:true}))));
 assert.equal(results.filter(Boolean).length,2);assert.equal(await store.quotaUsed(context.bucket),2);
 assert.equal(await consumeLaunchQuota(store,'unentitled','api',-1),false);assert.equal(await consumeLaunchQuota(store,'unentitled','api',0),false);
});
test('unentitled account stays blocked before any provider execution',async()=>{
 const store=createMemoryStore(),account=await store.createAccount('unentitled-fixture@example.com'),key=await store.issueKey(account.id,'fixture',['*']);
 let called=false;const router=new ProviderRouter([]);router.get=()=>{called=true;throw Error('must_not_call');};
 const result=await createGateway({store,router}).handle({apiKey:key.plaintextOnce!,category:'sim',action:'paid',input:{}});
 assert.equal(result.ok,false);assert.equal(called,false);
});
