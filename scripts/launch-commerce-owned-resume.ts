/** Publication orchestration only. No implicit credentials, owner, or production approval. */
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import type {PrismaClient} from '@prisma/client';
import {transformBundle,validateBundle,type Bundle} from './launch-commerce-owned-transform';
import {persistOwnedBundle,type PublicationGate} from './launch-commerce-owned-persist';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
import {publishPublicGraph,type PublicGraph} from './launch-commerce-owned-graph';

export type ResumeGates = PublicationGate & {
 manifestSha256:string;
 /** Explicit reviewed subset; absent means the original full 1,000-store corpus. */
 publicationSelection?: { parentManifestSha256:string; storeIds:string[]; expectedSignals:number };
 capacityReference:string;
 measuredDatabaseGrowthBytes:number;
 verifyCapacity:(reference:string,bytes:number)=>Promise<boolean>;
 /** Independently approved public graph publication, with exact conflict checks. */
 ensurePublicGraph?:(graph:PublicGraph,bundle:Bundle)=>Promise<void>;
 /** Database signal/evidence audit must fail closed; returning HTTP success is insufficient. */
 auditPersistedBundle:(bundle:Bundle)=>Promise<boolean>;
};
export async function runOwnedPublication(db:PrismaClient,dir:string,checkpointFile:string,gates:ResumeGates){
 const raw=await readFile(join(dir,'manifest.json'));const sha=createHash('sha256').update(raw).digest('hex');
 const manifest=JSON.parse(raw.toString());
 const selection=gates.publicationSelection; const requiredCount=selection?.storeIds.length??1000, expectedSignals=selection?.expectedSignals??205;
 if(selection&&(!/^[a-f0-9]{64}$/.test(selection.parentManifestSha256)||manifest.parentManifestSha256!==selection.parentManifestSha256||manifest.publicationSelection!=='EXACT_COMPLETE_STORE_BUNDLES'||requiredCount<1||requiredCount>1000||new Set(selection.storeIds).size!==requiredCount||!Number.isSafeInteger(expectedSignals)||expectedSignals<0||expectedSignals>205||JSON.stringify([...selection.storeIds].sort())!==JSON.stringify(manifest.records.map((r:any)=>r.sourceStoreId).sort())))throw Error('Explicit reviewed complete-store subset required');
 if(sha!==gates.manifestSha256||manifest.complete!==true||manifest.scope!=='EVIDENCE_CHAIN_ONLY'||manifest.sourceStoreCount!==requiredCount||manifest.records?.length!==requiredCount||manifest.records.some((r:any)=>r.error))throw Error('Exact complete reviewed source manifest required');
 if(new Set(manifest.records.map((r:any)=>r.sourceStoreId)).size!==requiredCount||new Set(manifest.records.map((r:any)=>r.domain)).size!==requiredCount||manifest.records.reduce((n:number,r:any)=>n+(r.counts?.signal??0),0)!==expectedSignals)throw Error('Reviewed unique corpus and 205 signal reconciliation required');
 if(!gates.accountId||!gates.proofReference||!gates.schemaChecksum||!gates.backupReference||!await gates.verifyAuthenticatedDestination(gates.accountId,gates.proofReference)||!await gates.verifySchemaAndBackup(gates.schemaChecksum,gates.backupReference))throw Error('Authenticated destination / reviewed schema / recoverable backup missing');
 if(!gates.capacityReference||!Number.isSafeInteger(gates.measuredDatabaseGrowthBytes)||gates.measuredDatabaseGrowthBytes<=0||!await gates.verifyCapacity(gates.capacityReference,gates.measuredDatabaseGrowthBytes))throw Error('Measured database growth and confirmed production capacity required');
 let state:any={version:'account-owned-publication-resume-v1',accountId:gates.accountId,manifestSha256:sha,startedAt:new Date().toISOString(),records:[],complete:false};
 try{const prior=JSON.parse(await readFile(checkpointFile,'utf8'));if(prior.accountId!==gates.accountId||prior.manifestSha256!==sha)throw Error('Checkpoint destination/source mismatch');state=prior;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
 const save=async()=>{await writeFile(checkpointFile+'.tmp',JSON.stringify(state,null,2));await rename(checkpointFile+'.tmp',checkpointFile);};
 state.complete=false;await save();
 for(const entry of manifest.records){
  try{
  if(basename(entry.file)!==entry.file||!entry.file.endsWith('.json.gz'))throw Error('Unsafe package path');
  const bytes=await readFile(join(dir,entry.file));if(createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Package evidence hash mismatch');
  const source=JSON.parse(gunzipSync(bytes).toString('utf8'));validateBundle(source.bundle);
  const bundle=transformBundle(source.bundle,gates.accountId).bundle;
  // Replay every checkpoint through immutable equality checks; never trust a stale success marker.
  if(gates.ensurePublicGraph)await gates.ensurePublicGraph(source.graph,source.bundle);
  else await publishPublicGraph(db,source.graph,source.bundle);
  const result=await persistOwnedBundle(db,bundle,digest(bundle),gates);
  if(!await gates.auditPersistedBundle(bundle)){
   await db.noroDataCommerceStore.update({where:{id:result.storeId},data:{current:{...bundle.store[0].current,publicationState:'FAILED',publicationContentHash:digest(bundle)},monitoringStatus:'PAUSED'}});
   throw Error('Persisted evidence/signals audit failed; store hidden');
  }
  const record={sourceStoreId:entry.sourceStoreId,destinationStoreId:result.storeId,packageSha256:entry.sha256,publicationContentHash:digest(bundle),counts:result.counts,lastVerifiedAt:new Date().toISOString(),state:'VERIFIED'};
  const index=state.records.findIndex((r:any)=>r.sourceStoreId===entry.sourceStoreId);if(index>=0)state.records[index]=record;else state.records.push(record);
  await save();
  }catch(error){state.failure={sourceStoreId:entry.sourceStoreId,category:'PUBLICATION_FAILED',observedAt:new Date().toISOString()};await save();throw error;}
 }
 state.complete=true;state.failure=null;state.finishedAt=new Date().toISOString();await save();return state;
}
