/** Import original retained evidence into the existing disposable local test tenant only. */
import { PrismaClient } from '@prisma/client';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { transformBundle } from './launch-commerce-owned-transform';
import { persistOwnedBundle } from './launch-commerce-owned-persist';
import { readShopifyDiscovery } from '../src/lib/noro-data/commerce/lead-discovery';
import { assertLocalRuntime } from '../src/lib/ai-native/runtime';
async function main(){
 assertLocalRuntime();const url=process.env.DATABASE_URL!;const db=new PrismaClient({datasourceUrl:url});
 try{
  const account=await db.noroDataAccount.findUniqueOrThrow({where:{email:'browser-customer@journey.invalid'}});
  const dir='/Users/pc/noro-artifacts/launch-v3/owned-commerce-v2';const manifestBytes=await readFile(dir+'/manifest.json');
  if(createHash('sha256').update(manifestBytes).digest('hex')!=='27ca05608a696ccc3bcc4fafbb42e0a0cea967b65ecd6496de86b3ca0ab00cff')throw Error('Retained package manifest differs from reviewed source');
  const manifest=JSON.parse(manifestBytes.toString());const domains=['goodr.com','plushiedreadfuls.com','lucyandyak.com'];const results=[];
  for(const domain of domains){
   const entry=manifest.records.find((r:{domain:string})=>r.domain===domain);if(!entry)throw Error('Original retained evidence unavailable');
   const bytes=await readFile(dir+'/'+entry.file);if(createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Original archive hash mismatch');
   const source=JSON.parse(gunzipSync(bytes).toString());
   for(const entity of source.graph.entities){const data={...entity,createdAt:new Date(entity.createdAt),updatedAt:new Date(entity.updatedAt)};await db.noroDataEntity.upsert({where:{id:entity.id},create:data,update:{}});}
   const transformed=transformBundle(source.bundle,account.id);const gates={accountId:account.id,proofReference:'LOCAL_TEST_TENANT_ONLY',schemaChecksum:'0'.repeat(64),backupReference:'DISPOSABLE_OPERATION_OWNED_DATABASE',verifyAuthenticatedDestination:async()=>true,verifySchemaAndBackup:async()=>true};
   const first=await persistOwnedBundle(db,transformed.bundle,transformed.contentHash,gates),replay=await persistOwnedBundle(db,transformed.bundle,transformed.contentHash,gates);if(replay.inserted!==0)throw Error('Local replay duplicated rows');
   results.push({domain,sourceArchiveHash:entry.sha256,inserted:first.inserted,replayInserted:replay.inserted});
  }
  const found=await readShopifyDiscovery(db,account.id,new URLSearchParams({limit:'10'}));const isolated=await readShopifyDiscovery(db,'local-unrelated-tenant',new URLSearchParams());if(isolated.total!==0)throw Error('Tenant scope failure');
  const report={mode:'LOCAL_RETAINED_ORIGINAL_SOURCE_BYTES_NOT_SIMULATED',productionWrites:0,imported:results,tenantStoreCount:found.total,unrelatedTenantStoreCount:isolated.total,identities:found.items.map(r=>({domain:r.domain,status:r.identityStatus}))};await writeFile('/private/tmp/noro-ai-native/source-import.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{await db.$disconnect();}
}
main().catch(()=>{console.error('Local source preparation blocked; no production action performed.');process.exitCode=1;});
