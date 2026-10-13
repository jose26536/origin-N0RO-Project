import type { Prisma } from '@prisma/client';
import { completeness,type Catalog,type Change } from './types';
export async function insertStagedSnapshot(tx:Prisma.TransactionClient,accountId:string,storeId:string,snapshotId:string,catalog:Catalog,changes:Change[]){
 const template=JSON.stringify({...catalog,products:[],evidence:catalog.evidence.map(({body:_body,...e})=>e)});
 const refs=JSON.stringify(changes.map(c=>({...c,before:['removed_product','product_change'].includes(c.kind)?null:c.before,after:['new_product','product_change'].includes(c.kind)?null:c.after})));
 await tx.$executeRaw`
 WITH products AS (SELECT r."current" FROM "NoroDataCommerceIngestBatch" b CROSS JOIN LATERAL jsonb_to_recordset(b."payload") r("current" jsonb) WHERE b."accountId"=${accountId} AND b."ingestId"=${snapshotId}),
 previous AS (SELECT COALESCE(jsonb_object_agg(p.value->>'id',p.value),'{}'::jsonb) AS map FROM "NoroDataCommerceStore" s CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s."current"->'products','[]'::jsonb)) p WHERE s."id"=${storeId} AND s."accountId"=${accountId}),
 current_map AS (SELECT COALESCE(jsonb_object_agg(p."current"->>'id',p."current"),'{}'::jsonb) AS map FROM products p),
 changes AS (SELECT COALESCE(jsonb_agg(c.value||jsonb_build_object('before',CASE WHEN c.value->>'kind' IN ('removed_product','product_change') THEN previous.map->(c.value->>'productId') ELSE c.value->'before' END,'after',CASE WHEN c.value->>'kind' IN ('new_product','product_change') THEN current_map.map->(c.value->>'productId') ELSE c.value->'after' END)),'[]'::jsonb) AS value FROM jsonb_array_elements(${refs}::jsonb) c CROSS JOIN previous CROSS JOIN current_map)
 INSERT INTO "NoroDataCommerceSnapshot" ("id","accountId","storeId","observedAt","complete","completeness","catalog","changes") SELECT ${snapshotId},${accountId},${storeId},${new Date(catalog.observedAt)},${completeness(catalog)==='COMPLETE'},${completeness(catalog)},${template}::jsonb||jsonb_build_object('products',(SELECT COALESCE(jsonb_agg("current"),'[]'::jsonb) FROM products)),changes.value FROM changes`;
}
export async function updateStagedProjection(tx:Prisma.TransactionClient,accountId:string,storeId:string,snapshotId:string,catalog:Catalog,removedIds:string[]){
 const template=JSON.stringify({...catalog,evidence:[],products:[]});
 await tx.$executeRaw`
 WITH products AS (SELECT r."current" FROM "NoroDataCommerceIngestBatch" b CROSS JOIN LATERAL jsonb_to_recordset(b."payload") r("current" jsonb) WHERE b."accountId"=${accountId} AND b."ingestId"=${snapshotId}),
 previous AS (SELECT COALESCE(jsonb_object_agg(p.value->>'id',p.value),'{}'::jsonb) AS map FROM "NoroDataCommerceStore" s CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s."current"->'products','[]'::jsonb)) p WHERE s."id"=${storeId} AND s."accountId"=${accountId}),
 retained AS (SELECT p.value AS value FROM previous CROSS JOIN LATERAL jsonb_each(previous.map) p WHERE NOT EXISTS(SELECT 1 FROM products n WHERE n."current"->>'id'=p.key) AND NOT (p.key=ANY(${removedIds}::text[]))),
 projected AS (SELECT CASE WHEN NOT (p."current" ? 'pageHash') AND previous.map->(p."current"->>'id')->>'pageHash' IS NOT NULL THEN p."current"||jsonb_build_object('pageHash',previous.map->(p."current"->>'id')->'pageHash','pageEvidenceId',previous.map->(p."current"->>'id')->'pageEvidenceId') ELSE p."current" END AS value FROM products p CROSS JOIN previous UNION ALL SELECT value FROM retained)
 UPDATE "NoroDataCommerceStore" SET "current"=${template}::jsonb||jsonb_build_object('products',(SELECT COALESCE(jsonb_agg(value),'[]'::jsonb) FROM projected)) WHERE "id"=${storeId} AND "accountId"=${accountId}`;
}
