import { Prisma } from '@prisma/client';
import { commerceId } from './identity';
import { completeness, type Catalog } from './types';
import { COMMERCE_RULE_ID, COMMERCE_RULE_VERSION } from './signals';

// Final promotion runs on the server: no per-product round trips or repeated large JSON parameters.
export async function appendStagedObservations(tx:Prisma.TransactionClient,accountId:string,storeId:string,snapshotId:string,catalog:Catalog){
 const refs=[...new Set([catalog.storeEvidenceId??catalog.evidence[0]?.id,catalog.homeEvidenceId,...(catalog.detections??[]).map(d=>d.evidence.evidenceId),...(catalog.coverage?.evidenceIds??[])].filter((s):s is string=>!!s))];
 const linked=await tx.noroDataCommerceEvidence.count({where:{accountId,storeId,id:{in:refs}}});if(!refs.length||linked!==refs.length)throw new Error('Invalid observation evidence linkage');
 await tx.noroDataCommerceObservation.create({data:{id:commerceId(accountId,snapshotId,storeId),accountId,storeId,entityId:storeId,entityType:'store',snapshotId,observedAt:new Date(catalog.observedAt),sourceUrl:catalog.url,method:catalog.provider,evidenceIds:refs,confidence:1,reliability:'DIRECT_PUBLIC_SOURCE',completeness:completeness(catalog),value:JSON.parse(JSON.stringify({domain:catalog.domain,name:catalog.name,url:catalog.url,pageHash:catalog.pageHash,technology:catalog.technology,detections:catalog.detections,coverage:catalog.coverage,identity:catalog.identity,currencyResolution:catalog.currencyResolution,observedProductIds:catalog.products.map(p=>p.id)}))}});
 const products=await tx.$executeRaw`INSERT INTO "NoroDataCommerceObservation" ("id","accountId","storeId","entityId","entityType","snapshotId","observedAt","value","sourceUrl","method","evidenceIds","confidence","reliability","completeness") SELECT r."observationId",${accountId},${storeId},r."id",'product',${snapshotId},${new Date(catalog.observedAt)},r."current",COALESCE(r."current"->>'url',${catalog.url}),${catalog.provider},r."evidenceIds",1,'DIRECT_PUBLIC_SOURCE',${completeness(catalog)} FROM "NoroDataCommerceIngestBatch" b CROSS JOIN LATERAL jsonb_to_recordset(b."payload") AS r("id" text,"observationId" text,"current" jsonb,"evidenceIds" text[]) WHERE b."accountId"=${accountId} AND b."ingestId"=${snapshotId}`;
 const events=await tx.$executeRaw`
 WITH baseline AS (
  SELECT s."id", o."id" AS "observationId", o."evidenceIds"
  FROM "NoroDataCommerceSnapshot" s LEFT JOIN "NoroDataCommerceObservation" o ON o."snapshotId"=s."id" AND o."accountId"=s."accountId" AND o."storeId"=s."storeId" AND o."entityType"='store'
  WHERE s."accountId"=${accountId} AND s."storeId"=${storeId} AND s."id"<>${snapshotId} AND s."observedAt"<${new Date(catalog.observedAt)} AND s."complete" AND s."completeness"='COMPLETE' AND s."catalog"->>'provider'=${catalog.provider}
  ORDER BY s."observedAt" DESC LIMIT 1
 ), rows AS (
  SELECT r.*, old."id" AS "beforeId", old."value" AS "beforeValue", old."evidenceIds" AS "beforeEvidence"
  FROM "NoroDataCommerceIngestBatch" b CROSS JOIN LATERAL jsonb_to_recordset(b."payload") AS r("id" text,"observationId" text,"current" jsonb,"evidenceIds" text[],"eventIds" jsonb)
  LEFT JOIN LATERAL (SELECT o.* FROM "NoroDataCommerceObservation" o WHERE o."accountId"=${accountId} AND o."storeId"=${storeId} AND o."entityId"=r."id" AND o."entityType"='product' AND o."method"=${catalog.provider} AND o."observedAt"<${new Date(catalog.observedAt)} ORDER BY o."observedAt" DESC LIMIT 1) old ON true
  WHERE b."accountId"=${accountId} AND b."ingestId"=${snapshotId}
 ) INSERT INTO "NoroDataCommerceChange" ("id","accountId","storeId","entityId","eventType","previousValue","newValue","detectedAt","beforeObservationId","afterObservationId","evidenceIds","ruleId","ruleVersion")
 SELECT r."eventIds"->>event_type,${accountId},${storeId},r."id",event_type,
 COALESCE(r."beforeValue",CASE WHEN event_type='NEW_PRODUCT' THEN jsonb_build_object('baselineSnapshotId',(SELECT "id" FROM baseline),'productAbsent',true) ELSE 'null'::jsonb END),r."current",${new Date(catalog.observedAt)},COALESCE(r."beforeId",CASE WHEN event_type='NEW_PRODUCT' THEN (SELECT "observationId" FROM baseline) END),r."observationId",
 ARRAY(SELECT DISTINCT unnest(COALESCE(r."beforeEvidence",CASE WHEN event_type='NEW_PRODUCT' THEN (SELECT "evidenceIds" FROM baseline) END,'{}'::text[])||r."evidenceIds")),${COMMERCE_RULE_ID},${COMMERCE_RULE_VERSION}
 FROM rows r CROSS JOIN LATERAL unnest(
 CASE WHEN r."beforeId" IS NULL THEN ARRAY[CASE WHEN EXISTS(SELECT 1 FROM baseline) THEN 'NEW_PRODUCT' ELSE 'FIRST_OBSERVED_PRODUCT' END]
 WHEN r."beforeValue"->>'currency'=r."current"->>'currency' AND (r."current"->>'currency') ~ '^[A-Z]{3}$' AND (r."beforeValue"->>'price')::numeric<>(r."current"->>'price')::numeric
 THEN CASE WHEN (r."current"->>'price')::numeric<(r."beforeValue"->>'price')::numeric THEN ARRAY['PRICE_CHANGE','PRICE_DROP'] ELSE ARRAY['PRICE_CHANGE'] END ELSE '{}'::text[] END
 ) AS event_type`;
 return{observations:products+1,events};
}
