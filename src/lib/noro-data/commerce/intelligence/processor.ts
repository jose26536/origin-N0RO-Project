import type {PrismaClient} from '@prisma/client';
import {compareObservations} from './events';
import {generateSignals,type Policy} from './signals';
import {resolveCompany} from './company';
import {IntelligenceRepository,observationsFromRows} from './repository';
import {comparablePair} from './history';
import {catalogAbsenceEvidence} from './catalog-evidence';
import {assertReplayableCommerceHistory} from '../publication-scope';
// Processes existing durable observations only. It never fetches/crawls or creates observations.
// Repeated execution is safe through event IDs + signal fingerprints, not a new queue.
export async function processStoreIntelligence(db:PrismaClient,accountId:string,storeId:string,policy?:Policy){
 const store=await db.noroDataCommerceStore.findFirst({where:{id:storeId,accountId},select:{id:true,accountId:true,domain:true,canonicalDomain:true,domainEntityId:true}});if(!store)return null;
 await assertReplayableCommerceHistory(db,accountId,storeId);
 const headers=await db.noroDataCommerceObservation.findMany({where:{accountId,storeId,entityType:'store'},orderBy:[{observedAt:'asc'},{id:'asc'}]});
 if(headers.length<2)return {status:'INSUFFICIENT_HISTORY',events:0,signals:0,duplicatesPrevented:0};
 const rows=observationsFromRows(await db.noroDataCommerceObservation.findMany({where:{accountId,storeId},orderBy:[{observedAt:'asc'},{id:'asc'}]}) as unknown as Record<string,unknown>[]);const anchors=observationsFromRows(headers as unknown as Record<string,unknown>[]);const events=[];
 for(let i=1;i<anchors.length;i++){const before=anchors[i-1],after=anchors[i];const gate=comparablePair(before,after,store.canonicalDomain??store.domain);if(!['COMPARABLE_COMPLETE','COMPARABLE_PARTIAL_SAFE'].includes(gate.classification))continue;events.push(...await catalogAbsenceEvidence(db,compareObservations(rows.filter(o=>o.snapshotId===before.snapshotId),rows.filter(o=>o.snapshotId===after.snapshotId)),accountId,storeId,[before.snapshotId,after.snapshotId]));}
 const graph=await db.noroDataEntity.findMany({select:{id:true,type:true,displayName:true,attributes:true,storagePolicy:true}});const links=await db.noroDataRelationship.findMany({where:{fromId:store.domainEntityId??'',kind:'RESOLVES_TO',canonical:true}});const bridge=resolveCompany(store.domainEntityId,store.domain,graph,links);const repo=new IntelligenceRepository(db);const appendedEvents=await repo.appendEvents(events);const signals=generateSignals(events,rows,{accountId,storeId,domainId:bridge.domainId,companyId:bridge.companyId,generatedAt:new Date().toISOString()},policy);const persisted=await repo.persist(signals);return {status:signals.length?'SIGNALS_SUPPORTED':'INSUFFICIENT_HISTORY_OR_NO_SUPPORTED_CHANGE',events:appendedEvents,signals:signals.length,...persisted,bridge};
}
