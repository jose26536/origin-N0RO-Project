import {PrismaClient} from '@prisma/client';
import {readFile,writeFile} from 'node:fs/promises';
import {generateSignals,observedCatalogCount,fingerprintFor} from '../src/lib/noro-data/commerce/intelligence/signals';
import {fromRow,observationsFromRows} from '../src/lib/noro-data/commerce/intelligence/repository';
import {digest,stable} from '../src/lib/noro-data/commerce/intelligence/events';
import type {Event} from '../src/lib/noro-data/commerce/intelligence/types';
async function main(){
 const url=new URL(process.env.COMMERCE_SOURCE_DATABASE_URL??'');if(url.hostname!=='127.0.0.1')throw Error('Existing local source only');url.searchParams.set('connection_limit','1');
 const ids=[...JSON.parse(await readFile('docs/noro-commerce-phase2-5-evidence/recrawl.json','utf8')).stores,...JSON.parse(await readFile('/private/tmp/noro-phase3-3/ingest.json','utf8')).stores].map((s:any)=>s.storeId);if(ids.length!==1000||new Set(ids).size!==1000)throw Error('Invalid cohort');
 const db=new PrismaClient({datasourceUrl:url.href});try{
 await db.$executeRawUnsafe('SET default_transaction_read_only = on');
 const raw=await db.noroDataCommerceSignal.findMany({where:{storeId:{in:ids}}}),source=raw.map(s=>fromRow(s as unknown as Record<string,unknown>));
 const observationIds=[...new Set(source.flatMap(s=>s.observationIds))];
 const observations=observationsFromRows(await db.noroDataCommerceObservation.findMany({where:{id:{in:observationIds}}}) as unknown as Record<string,unknown>[]);
 const snapshotIds=[...new Set(observations.map(o=>o.snapshotId))],headers=await db.noroDataCommerceObservation.findMany({where:{snapshotId:{in:snapshotIds},entityType:'store'}});
 const groups=await db.$queryRawUnsafe<any[]>(`SELECT "snapshotId",count(*)::int n FROM "NoroDataCommerceObservation" WHERE "snapshotId"=ANY($1::text[]) AND "entityType"='product' GROUP BY "snapshotId"`,snapshotIds);
 const failures:any[]=[],headerObs=observationsFromRows(headers as unknown as Record<string,unknown>[]);
 for(const header of headerObs){try{const n=observedCatalogCount(header.snapshotId,[header]),actual=groups.find(g=>g.snapshotId===header.snapshotId)?.n??0;if(n!==actual||!Array.isArray(header.value.observedProductIds))failures.push({snapshotId:header.snapshotId,reason:'Count/list mismatch',listCount:n,productObservations:actual});}catch(e){failures.push({snapshotId:header.snapshotId,reason:e instanceof Error?e.message:'Invalid header'});}}
 const eventIds=[...new Set(source.flatMap(s=>s.eventIds))],events=JSON.parse(JSON.stringify(await db.noroDataCommerceChange.findMany({where:{id:{in:eventIds}}}))) as Event[];
 let matched=0;for(const s of source){try{const obs=observations.filter(o=>o.accountId===s.accountId&&o.storeId===s.storeId),es=events.filter(e=>e.accountId===s.accountId&&e.storeId===s.storeId);const ttl=s.validUntil?{[s.signalType]:(Date.parse(s.validUntil)-Date.parse(s.validFrom))/1000}:{};const generated=generateSignals(es,obs,{accountId:s.accountId,storeId:s.storeId,domainId:s.domainId??undefined,companyId:s.companyId??undefined,generatedAt:s.generatedAt},{version:s.policyVersion,ttlSeconds:ttl});const same=generated.find(g=>g.signalFingerprint===s.signalFingerprint);if(!same||same.confidence!==s.confidence||same.severity!==s.severity||stable(same.featureValues)!==stable(s.featureValues)||fingerprintFor(same)!==s.signalFingerprint||same.signalId!==digest(['signal',s.signalFingerprint]))failures.push({signalId:s.signalId,reason:'Signal compact reconstruction differs'});else matched++;}catch(e){failures.push({signalId:s.signalId,reason:e instanceof Error?e.message:'Reconstruction failed'});}}
 const result={reality:'REAL_EXISTING_SOURCE_REPLAY',capturedAt:new Date().toISOString(),signalStores:new Set(source.map(s=>s.storeId)).size,observationGroups:headers.length,observationsRequired:observations.length,eventsRequired:events.length,signalsTested:source.length,signalsIdentical:matched,failures,passed:failures.length===0&&matched===source.length,productionWrites:0,sourceWrites:0};await writeFile('docs/launch-execution/owned-signal-equivalence.json',JSON.stringify(result,null,2));console.log(JSON.stringify({groups:result.observationGroups,signals:result.signalsTested,matched,failures:failures.length,passed:result.passed}));
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Equivalence failed');process.exitCode=1;});
