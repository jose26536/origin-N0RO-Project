import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { createPrismaStore } from './persist';
import { verifiedSupabaseAccount } from './oauth-account';
import type { User } from '@supabase/supabase-js';
import { withLaunchQuota } from './launch-quota';
const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
if(url && !['127.0.0.1','localhost'].includes(new URL(url).hostname))throw Error('Explicit isolated loopback database required');

test('PostgreSQL: concurrent password signup persists one credential and grant; rejected retries never change it', {skip:!url}, async()=>{
 const db=new PrismaClient({datasourceUrl:url});const store=createPrismaStore(db);const email=`race-${randomUUID()}@integration.invalid`;
 try {
  const results=await Promise.allSettled(['first-hash','second-hash','third-hash'].map(passwordHash=>store.createAccount(email,{passwordHash,rejectExisting:true})));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  const account=await db.noroDataAccount.findUniqueOrThrow({where:{email}});
  assert.ok(['first-hash','second-hash','third-hash'].includes(account.passwordHash!));
  const winningHash=account.passwordHash;
  await assert.rejects(store.createAccount(email,{passwordHash:'replacement',rejectExisting:true}),/account_exists/);
  assert.equal((await db.noroDataAccount.findUniqueOrThrow({where:{email}})).passwordHash,winningHash);
  assert.equal(await db.noroDataLedger.count({where:{accountId:account.id,reason:'free_tier_grant'}}),1);
 }finally{await db.$disconnect();}
});

test('PostgreSQL: failed quota reservations refund exactly once and concurrent completed actions cannot overspend', {skip:!url}, async()=>{
 const db=new PrismaClient({datasourceUrl:url});const store=createPrismaStore(db),context={bucket:`quota-integration:${randomUUID()}`,limit:5};
 try {
  await Promise.all(Array.from({length:30},(_,i)=>withLaunchQuota(store,context,async()=>{if(i%2)throw Error('fixture_failure');return {ok:false};}).catch(()=>null)));
  assert.equal(await store.quotaUsed(context.bucket),0);
  const done=await Promise.all(Array.from({length:30},()=>withLaunchQuota(store,context,async()=>({ok:true}))));
  assert.equal(done.filter(Boolean).length,5);assert.equal(await store.quotaUsed(context.bucket),5);
  let called=false;assert.equal(await withLaunchQuota(store,{bucket:'locked-integration',limit:0},async()=>{called=true;return {ok:true};}),null);assert.equal(called,false);
 }finally{await db.$disconnect();}
});

test('PostgreSQL: verified subject binding survives client recreation, repeated callbacks and email changes without crossing tenants', {skip:!url}, async()=>{
 const db=new PrismaClient({datasourceUrl:url});const store=createPrismaStore(db);const subject=randomUUID();
 const user={id:subject,email:`identity-${subject}@integration.invalid`,email_confirmed_at:new Date().toISOString()} as User;
 try {
  const results=await Promise.all([verifiedSupabaseAccount(store,user),verifiedSupabaseAccount(store,user),verifiedSupabaseAccount(store,user)]);
  assert.equal(new Set(results.map(x=>x.account.id)).size,1);assert.equal(results.filter(x=>x.created).length,1);
  const own=results[0].account.id;const other=await store.createAccount(`other-${subject}@integration.invalid`);
  const reopened=createPrismaStore(db);
  const result=await verifiedSupabaseAccount(reopened,{...user,email:other.email});
  assert.equal(result.account.id,own);assert.notEqual(result.account.id,other.id);assert.equal(result.created,false);
  assert.equal(await db.noroDataLedger.count({where:{accountId:own,reason:'free_tier_grant'}}),1);
  assert.equal(await db.noroDataIdempotency.count({where:{id:`auth:supabase:v1:${subject}`,accountId:own}}),1);
  await assert.rejects(verifiedSupabaseAccount(store,{...user,email_confirmed_at:undefined}));
 }finally{await db.$disconnect();}
});
