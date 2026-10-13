import type {PrismaClient} from '@prisma/client';
import type {Event} from './types';
// Corroboration only: event facts/IDs/rules are unchanged. Full source references are deterministic.
export async function catalogAbsenceEvidence(db:PrismaClient,events:Event[],accountId:string,storeId:string,snapshotIds:string[]){
 const absence=new Set(['PRODUCT_ADDED','PRODUCT_REMOVED','VARIANT_REMOVED']);if(!events.some(e=>absence.has(e.eventType)))return events;
 if(events.some(e=>e.accountId!==accountId||e.storeId!==storeId))throw Error('Tenant evidence context mismatch');
 if(new Set(snapshotIds).size!==2||await db.noroDataCommerceSnapshot.count({where:{accountId,storeId,id:{in:snapshotIds},complete:true,completeness:'COMPLETE'}})!==2)throw Error('Absence requires two complete catalog snapshots');
 const proof=await db.noroDataCommerceEvidence.findMany({where:{accountId,storeId,snapshotId:{in:snapshotIds}},select:{id:true}});if(!proof.length)throw Error('Missing full catalog evidence');
 return events.map(e=>absence.has(e.eventType)?{...e,evidenceIds:[...new Set([...e.evidenceIds,...proof.map(p=>p.id)])].sort()}:e);
}
