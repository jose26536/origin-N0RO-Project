import assert from 'node:assert/strict';
import {test} from 'node:test';
import {customerReadiness,type ReadinessDependencies} from './customer-readiness';
import {accountControlReference} from './account-auth';
const deps:ReadinessDependencies={account:async()=>({id:'acct_private_fixture'}),reference:accountControlReference,identity:async()=> 'MATCHED',products:async()=>[{product:'leads',entitled:true,state:'trialing',trialEnd:new Date(Date.now()+172800000).toISOString()}],stores:async()=>3};
test('signed-in support evidence is private, account-scoped, and contains no account IDs or credentials',async()=>{
 const response=await customerReadiness(deps),raw=await response.text(),body=JSON.parse(raw);
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(body.accountControlVerified,true);assert.match(body.destinationReference,/^DESTINATION_[a-f0-9]{32}$/);assert.equal(body.shopifyAccess,true);
 assert.doesNotMatch(raw,/acct_private|email|cookie|password|token|cus_|sub_|cs_/i);
 assert.notEqual(accountControlReference('acct_other_fixture'),body.destinationReference);
});
test('anonymous readiness never queries customer or corpus state',async()=>{
 let called=false;const response=await customerReadiness({...deps,account:async()=>null,stores:async()=>{called=true;return 3;}});
 assert.equal(response.status,401);assert.equal(called,false);
});
test('unmatched or unverifiable Supabase session cannot establish destination control',async()=>{
 for(const identity of ['MISMATCH','UNVERIFIED','UNAVAILABLE'] as const){const b=await(await customerReadiness({...deps,identity:async()=>identity})).json();assert.equal(b.accountControlVerified,false);assert.equal(b.destinationReference,null);}
});
test('session persistence never implies entitlement, populated corpus or publication approval',async()=>{
 const b=await(await customerReadiness({...deps,identity:async()=> 'ABSENT',products:async()=>[],stores:async()=>0})).json();
 assert.equal(b.accountPersisted,true);assert.equal(b.accountControlVerified,true);assert.equal(b.shopifyAccess,false);assert.equal(b.publicationApprovalRequired,true);
});
