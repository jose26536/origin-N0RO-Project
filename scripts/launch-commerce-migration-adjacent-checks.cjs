#!/usr/bin/env node
// Adjacent local-only tests after the migration rehearsal; no production URL accepted.
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const {PrismaClient}=require('@prisma/client');
const out=path.resolve(__dirname,'../docs/launch-execution');
async function main(){
 const url=process.env.NORO_REHEARSAL_DATABASE_URL;const parsed=new URL(url);
 if(parsed.hostname!=='127.0.0.1'||parsed.port!=='55438'||parsed.pathname!=='/postgres')throw Error('Refusing non-isolated database');
 const p=new PrismaClient({datasources:{db:{url}}});const checks=[];
 const assert=(name,pass,details={})=>{checks.push({name,pass,...details});if(!pass)throw Error(name);};
 const rejects=async(name,sql,expected)=>{let code;try{await p.$executeRawUnsafe(sql);}catch(e){code=e.meta?.code;}assert(name,code===expected,{postgresCode:code||null});};
 try{
 await p.$executeRawUnsafe('SET search_path TO rehearsal2');
 await rejects('cross_tenant_snapshot_rejected',`INSERT INTO "NoroDataCommerceSnapshot" (id,"accountId","storeId","observedAt",complete,catalog,changes,completeness) VALUES ('wrong-snap','tenant-b','a',NOW(),false,'{}','[]','PARTIAL')`,'23503');
 await rejects('cross_tenant_evidence_rejected',`INSERT INTO "NoroDataCommerceEvidence" (id,"accountId","storeId","snapshotId","sourceUrl","fetchedAt","contentHash","contentType",body) VALUES ('wrong-evidence','tenant-b','b','snap-a','https://b.test',NOW(),'fixture','text/html','synthetic')`,'23503');
 await rejects('cross_tenant_lease_rejected',`INSERT INTO "NoroDataCommerceCrawlLease" (id,"accountId","storeId",token,"expiresAt") VALUES ('wrong-lease','tenant-b','a','fixture',NOW())`,'23503');
 const columns=async(schema)=>await p.$queryRawUnsafe(`SELECT table_name,column_name,data_type,is_nullable,replace(coalesce(column_default,''),$1,'baseline') AS normalized_default FROM information_schema.columns WHERE table_schema=$1 AND table_name NOT LIKE 'NoroDataCommerce%' ORDER BY table_name,ordinal_position`,schema);
 const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert('restored_full_baseline_column_schema_identical',hash(await columns('rehearsal2'))===hash(await columns('restored2')));
 let rejected=false;try{await p.$transaction(async tx=>{await tx.$executeRawUnsafe('SET LOCAL search_path TO rehearsal2');await tx.$executeRawUnsafe('CREATE TABLE "LaunchAtomicFailureProbe" (id TEXT)');throw Error('intentional_failure');});}catch(e){rejected=e.message==='intentional_failure';}
 const probe=await p.$queryRawUnsafe(`SELECT to_regclass('rehearsal2."LaunchAtomicFailureProbe"')::text AS table`);
 assert('failed_transaction_leaves_no_partial_schema',rejected&&probe[0].table===null);
 await rejects('existing_commerce_schema_guard_refuses_reapply',`DO $$ BEGIN IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema='rehearsal2' AND table_name LIKE 'NoroDataCommerce%') THEN RAISE EXCEPTION 'Commerce schema already present'; END IF; END $$;`,'P0001');
 fs.writeFileSync(path.join(out,'commerce-migration-adjacent-checks.json'),JSON.stringify({classification:'SYNTHETIC_LOCAL_ONLY',executedAt:new Date().toISOString(),checks,productionChanged:false},null,2));
 console.log(JSON.stringify({pass:checks.length,fail:0,productionChanged:false}));
 }finally{await p.$disconnect();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
