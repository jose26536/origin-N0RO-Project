/** LOCAL ONLY: retained real source evidence, isolated test tenant, simulated entitlement. */
import { PrismaClient } from '@prisma/client';
import { readFile,writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { transformBundle } from './launch-commerce-owned-transform';
import { persistOwnedBundle } from './launch-commerce-owned-persist';
import { readShopifyDiscovery } from '../src/lib/noro-data/commerce/lead-discovery';
import { shopifyCsv } from '../src/lib/noro-data/commerce/lead-export';
import { createPrismaStore } from '../src/lib/noro-data/persist';
import { hashPassword } from '../src/lib/noro-data/account-auth';
async function main(){
 const raw=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
 if(!raw || new URL(raw).hostname!=='127.0.0.1'||new URL(raw).port!=='55459')throw Error('Exact operation-owned test database required');
 const db=new PrismaClient({datasourceUrl:raw});
 try{
  const store=createPrismaStore(db);
  const account=await store.createAccount('browser-customer@journey.invalid',{passwordHash:await hashPassword('LocalJourneyOnly-2026')});
  const dir='/Users/pc/noro-artifacts/launch-v3/owned-commerce-v2';
  const manifest=JSON.parse(await readFile(dir+'/manifest.json','utf8'));
  const entries=manifest.records.filter((x:{counts:{signal:number};compressedBytes:number})=>x.counts.signal>0).sort((a:{compressedBytes:number},b:{compressedBytes:number})=>a.compressedBytes-b.compressedBytes).slice(0,3);
  const before=await readShopifyDiscovery(db,account.id,new URLSearchParams());
  const imported=[];
  for(const entry of entries){
   const compressed=await readFile(dir+'/'+entry.file);
   if(createHash('sha256').update(compressed).digest('hex')!==entry.sha256)throw Error('Retained evidence archive hash mismatch');
   const source=JSON.parse(gunzipSync(compressed).toString());
   for(const e of source.graph.entities){
    const data={...e,createdAt:new Date(e.createdAt),updatedAt:new Date(e.updatedAt)};
    await db.noroDataEntity.upsert({where:{id:e.id},create:data,update:{}});
   }
   const t=transformBundle(source.bundle,account.id);
   const gates={accountId:account.id,proofReference:'LOCAL_FIXTURE_OWNERSHIP',schemaChecksum:'0'.repeat(64),backupReference:'DISPOSABLE_LOCAL_DATABASE',verifyAuthenticatedDestination:async()=>true,verifySchemaAndBackup:async()=>true};
   const first=await persistOwnedBundle(db,t.bundle,t.contentHash,gates);
   const replay=await persistOwnedBundle(db,t.bundle,t.contentHash,gates);
   if(replay.inserted!==0)throw Error('Replay duplicated data');
   imported.push({domain:entry.domain,rows:first.inserted,replayInserts:replay.inserted,sourceSignals:entry.counts.signal});
  }
  const now=Math.floor(Date.now()/1000);
  const details={id:'local-browser-entitlement',accountId:account.id,mode:'live',product:'leads',plan:'launch_trial',amountCents:9900,credits:0,createdAt:Date.now(),lastEventCreated:now,periodStart:0,periodEnd:0,terminal:false,suspended:false,status:'trialing',settled:[],trialStartedAt:now,trialEnd:now+172800};
  await db.noroDataBillingContract.upsert({where:{id:details.id},create:{id:details.id,accountId:account.id,mode:'live',product:'leads',details:JSON.stringify(details)},update:{details:JSON.stringify(details)}});
  const after=await readShopifyDiscovery(db,account.id,new URLSearchParams());
  const unrelated=await readShopifyDiscovery(db,'acct_unrelated_journey',new URLSearchParams());
  if(after.total!==3||unrelated.total!==0||!shopifyCsv(after).includes(imported[0].domain))throw Error('Real source visibility/export/isolation failed');
  const output={reality:'REAL_RETAINED_STOREFRONT_EVIDENCE_LOCAL_FIXTURE_TENANT_SIMULATED_ENTITLEMENT',productionWrites:0,before:before.total,after:after.total,unrelated:unrelated.total,imported,csvRows:after.items.length};
  await writeFile('/private/tmp/noro-execution-20261009/corpus-integration.json',JSON.stringify(output,null,2));console.log(JSON.stringify(output));
 }finally{await db.$disconnect()}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Local preparation failed');process.exitCode=1});
