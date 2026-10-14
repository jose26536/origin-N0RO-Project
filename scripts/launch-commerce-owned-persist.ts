/** Bounded historical publication. Caller must supply independently verified release gates. */
import {Prisma, type PrismaClient} from '@prisma/client';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
import {ownedTables,validateBundle,equalRow,type Bundle,type Row} from './launch-commerce-owned-transform';

export type PublicationGate = {
 accountId:string; proofReference:string; schemaChecksum:string; backupReference:string;
 verifyAuthenticatedDestination:(accountId:string,proofReference:string)=>Promise<boolean>;
 verifySchemaAndBackup:(schemaChecksum:string,backupReference:string)=>Promise<boolean>;
};
const models:Record<string,string>={store:'noroDataCommerceStore',product:'noroDataCommerceProduct',snapshot:'noroDataCommerceSnapshot',evidence:'noroDataCommerceEvidence',discoveryEvidence:'noroDataCommerceDiscoveryEvidence',observation:'noroDataCommerceObservation',change:'noroDataCommerceChange',assessment:'noroDataCommerceAssessment',alias:'noroDataCommerceStoreAlias',signal:'noroDataCommerceSignal'};
const dates=new Set(['observedAt','updatedAt','createdAt','fetchedAt','detectedAt','discoveredAt','firstObservedAt','lastObservedAt','lastSuccessfulCrawlAt','nextCrawlAt','generatedAt','windowStart','windowEnd','validFrom','validUntil']);
function prismaRow(row:Row){return Object.fromEntries(Object.entries(row).map(([key,value])=>[key,dates.has(key)&&typeof value==='string'?new Date(value):value===null&&['previousValue','newValue'].includes(key)?Prisma.JsonNull:value]));}
const plain=(row:Row)=>JSON.parse(JSON.stringify(row));
function batches(rows:Row[]){const out:Row[][]=[];let batch:Row[]=[],bytes=0;for(const row of rows){const size=Buffer.byteLength(JSON.stringify(row));if(size>64*1024*1024)throw Error('Single persisted row exceeds measured-safe size; publication blocked');if(batch.length&&(batch.length>=50||bytes+size>2*1024*1024)){out.push(batch);batch=[];bytes=0;}batch.push(row);bytes+=size;}if(batch.length)out.push(batch);return out;}

export async function persistOwnedBundle(db:PrismaClient,bundle:Bundle,contentHash:string,gates:PublicationGate){
 const audit=validateBundle(bundle), accountId=audit.accountId, store=bundle.store[0];
 if(accountId!==gates.accountId||digest(bundle)!==contentHash)throw Error('Destination or package hash mismatch');
 if(!gates.proofReference||!gates.schemaChecksum||!gates.backupReference||!await gates.verifyAuthenticatedDestination(accountId,gates.proofReference)||!await gates.verifySchemaAndBackup(gates.schemaChecksum,gates.backupReference))throw Error('Authenticated destination / schema / backup gate not proven');
 // Existing canonical graph must be audited/published separately. Never smuggle source tenant graph IDs.
 const graphIds=[...new Set([store.domainEntityId,...bundle.signal.flatMap(s=>[s.domainId,s.companyId]),...bundle.assessment.flatMap(a=>[a.payload?.domainId,a.payload?.companyId])].filter((id):id is string=>typeof id==='string'&&!!id))];
 for(const id of graphIds){const e=await db.noroDataEntity.findUnique({where:{id}});if(!e||!['domain','company'].includes(e.type)||e.storagePolicy!=='reusable_attributed'||JSON.parse(e.attributes).accountId)throw Error('Canonical public graph identity not independently published');}
 const marker={publicationState:'IMPORTING',publicationContentHash:contentHash};
 const existing=await db.noroDataCommerceStore.findFirst({where:{accountId,OR:[{id:store.id},{domain:store.domain},...(store.canonicalDomain?[{canonicalDomain:store.canonicalDomain}]:[])]}});
 if(existing&&(existing.id!==store.id||(existing.current as Row)?.publicationContentHash!==contentHash))throw Error('Conflicting existing customer store: no overwrite');
 if(!existing)await db.noroDataCommerceStore.create({data:prismaRow({...store,current:marker}) as never});
 let inserted=existing?0:1,duplicates=existing?1:0;
 // Signal predecessors must exist before descendants to satisfy tenant supersession FK.
 const pending=[...bundle.signal],signals:Row[]=[],done=new Set<string>();
 while(pending.length){const index=pending.findIndex(s=>!s.supersedesId||done.has(s.supersedesId));if(index<0)throw Error('Cyclic signal lineage');const [signal]=pending.splice(index,1);signals.push(signal);done.add(signal.signalId);}
 for(const table of ownedTables.filter(t=>t!=='store'))for(const batch of batches(table==='signal'?signals:bundle[table])){
   await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('commerce-publication'),hashtext(${accountId+':'+store.id}))`;
    for(const row of batch){const key=table==='signal'?'signalId':'id',model=(tx as any)[models[table]],prior=await model.findUnique({where:{[key]:row[key]}});if(prior){if(!equalRow(plain(prior),row))throw Error('Immutable row collision '+table);duplicates++;}else{await model.create({data:prismaRow(row)});inserted++;}}
   },{timeout:10000,maxWait:5000});
 }
 for(const table of ownedTables.filter(t=>t!=='store')){const count=await (db as any)[models[table]].count({where:{accountId,storeId:store.id}});if(count!==bundle[table].length)throw Error('Publication reconciliation mismatch '+table);}
 await db.noroDataCommerceStore.update({where:{id:store.id},data:{current:{...store.current,...marker,publicationState:'VERIFIED'},monitoringStatus:'PAUSED',crawlStatus:'IDLE'}});
 return {storeId:store.id,accountId,inserted,duplicates,state:'VERIFIED',counts:audit.counts};
}
