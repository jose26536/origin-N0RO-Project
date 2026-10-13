import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { commerceId } from './identity';
import { fenceCrawl } from './crawl-lease';
import type { Catalog } from './types';
import { COMMERCE_RULE_VERSION } from './signals';
export const PERSISTENCE_BATCH_PRODUCTS = 100;
export const PERSISTENCE_BATCH_BYTES = 512000;
export function splitEvidenceBody(body:string){const pieces:string[]=[];for(let offset=0;offset<body.length;){let end=Math.min(body.length,offset+120000);if(end<body.length&&body.charCodeAt(end-1)>=0xd800&&body.charCodeAt(end-1)<=0xdbff)end++;pieces.push(body.slice(offset,end));offset=end;}return pieces.length?pieces:[''];}
export async function stageCatalog(db: PrismaClient, accountId: string, storeId: string, catalog: Catalog) {
  const ingestId = commerceId(accountId, storeId, catalog.provider, catalog.observedAt);
  const evidenceIds = new Set(catalog.evidence.map(e=>e.id));
  const batches: unknown[][] = []; let batch: unknown[] = []; let bytes = 0;
  for (const product of catalog.products) {
    if((product.price===null)!==(product.currency===null)||product.price!==null&&(!/^\d+(?:\.\d+)?$/.test(product.price)||!product.currency||!/^[A-Z]{3}$/.test(product.currency)))throw new Error('Invalid monetary observation pair');
    for(const v of product.variants??[])if((v.price===null)!==(v.currency===null)||v.price!==null&&(!/^\d+(?:\.\d+)?$/.test(v.price)||!v.currency||!/^[A-Z]{3}$/.test(v.currency))||v.currency===null&&v.compareAtPrice!==null)throw new Error("Invalid variant monetary observation pair");
    const id = commerceId(accountId, storeId, product.id);
    const refs=[...new Set([product.evidenceId,product.pageEvidenceId,...product.collections.map(c=>c.evidenceId),...(product.variants??[]).map(v=>v.evidenceId)].filter((s):s is string=>!!s))];
    if (!refs.length || refs.some(ref=>!evidenceIds.has(ref))) throw new Error('Invalid observation evidence linkage');
    const observationId=commerceId(accountId,ingestId,id);
    const eventIds=Object.fromEntries(['FIRST_OBSERVED_PRODUCT','NEW_PRODUCT','PRICE_CHANGE','PRICE_DROP'].map(type=>[type,commerceId(accountId,observationId,type,COMMERCE_RULE_VERSION)]));
    const row = { id, accountId, storeId, sourceId: product.id, title: product.title, category: product.category, currency: product.currency, price: product.price, current: { ...product, entityId: id }, observationId, evidenceIds:refs,eventIds };
    const size = Buffer.byteLength(JSON.stringify(row));
    if (batch.length && (batch.length >= PERSISTENCE_BATCH_PRODUCTS || bytes + size > PERSISTENCE_BATCH_BYTES)) { batches.push(batch); batch = []; bytes = 0; }
    batch.push(row); bytes += size;
  }
  if (batch.length) batches.push(batch);
  for (const [ordinal, rows] of batches.entries()) {
    const payload = JSON.stringify(rows); const hash = createHash('sha256').update(payload).digest('hex');
    const id = commerceId(accountId, ingestId, String(ordinal));
    await db.$transaction(async tx => {
      await fenceCrawl(tx, accountId, storeId);
      await tx.$executeRaw`INSERT INTO "NoroDataCommerceIngestBatch" ("id","accountId","ingestId","ordinal","contentHash","payload") VALUES (${id},${accountId},${ingestId},${ordinal},${hash},${payload}::jsonb) ON CONFLICT ("id") DO NOTHING`;
      const existing = await tx.$queryRaw<{ contentHash: string }[]>`SELECT "contentHash" FROM "NoroDataCommerceIngestBatch" WHERE "id"=${id} AND "accountId"=${accountId}`;
      if (existing[0]?.contentHash !== hash) throw new Error('Conflicting ingest batch retry');
    }, { timeout: 10000, maxWait: 10000 });
  }
  for(const evidence of catalog.evidence){
    const {body,...metadata}=evidence;const pieces=splitEvidenceBody(body);
    for(let part=0;part<pieces.length;part++){
      const fragment=pieces[part];const contentHash=createHash('sha256').update(JSON.stringify([metadata,fragment])).digest('hex');const id=commerceId(accountId,ingestId,evidence.id,String(part));
      await db.$transaction(async tx=>{
        await fenceCrawl(tx,accountId,storeId);
        await tx.$executeRaw`INSERT INTO "NoroDataCommerceEvidencePart" ("id","accountId","ingestId","evidenceId","ordinal","contentHash","metadata","body") VALUES (${id},${accountId},${ingestId},${evidence.id},${part},${contentHash},${JSON.stringify(metadata)}::jsonb,${fragment}) ON CONFLICT ("id") DO NOTHING`;
        const rows=await tx.$queryRaw<{contentHash:string}[]>`SELECT "contentHash" FROM "NoroDataCommerceEvidencePart" WHERE "id"=${id} AND "accountId"=${accountId}`;
        if(rows[0]?.contentHash!==contentHash)throw new Error('Conflicting evidence batch retry');
      },{timeout:10000,maxWait:10000});
    }
  }
  return { ingestId, batches: batches.length };
}
