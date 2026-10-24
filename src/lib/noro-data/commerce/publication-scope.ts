import {Prisma,type PrismaClient} from '@prisma/client';
// A published evidence chain is a read-only research view, not a complete crawl baseline.
export function assertWritableCommerceHistory(current:unknown){
 const value=current && typeof current==='object'?current as Record<string,unknown>:{};
 if(value.publicationScope==='EVIDENCE_CHAIN_ONLY')throw Error('Commerce publication is read-only; full history rehydration required');
 if(value.publicationState!==undefined&&value.publicationState!=='VERIFIED')throw Error('Commerce publication is not finalized');
}
export async function assertReplayableCommerceHistory(db:PrismaClient,accountId:string,storeId:string){
 const rows=await db.$queryRaw<{publicationScope:string|null;publicationState:string|null}[]>(Prisma.sql`
  SELECT "current"->>'publicationScope' AS "publicationScope", "current"->>'publicationState' AS "publicationState"
  FROM "NoroDataCommerceStore" WHERE "id"=${storeId} AND "accountId"=${accountId}
 `);
 if(rows.length!==1)throw Error('Store ownership mismatch');
 assertWritableCommerceHistory({...(rows[0].publicationScope?{publicationScope:rows[0].publicationScope}:{}),...(rows[0].publicationState?{publicationState:rows[0].publicationState}:{})});
}
