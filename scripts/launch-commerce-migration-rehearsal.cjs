#!/usr/bin/env node
// Local-only migration rehearsal. Never accepts a production connection string.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'docs/launch-execution');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const names = ['20261004000000_noro_store_intelligence','20261004010000_noro_commerce_monitoring','20261006010000_noro_commerce_reliability','20261006020000_noro_commerce_intelligence','20261007002500_noro_commerce_history_assessment'];
const migrations = names.map(name => ({ name, sql: fs.readFileSync(path.join(root, 'prisma/migrations', name, 'migration.sql'), 'utf8') }));
// SQL-aware splitting: semicolons in quoted strings/functions must remain intact.
function split(sql) {
  let start=0, quote=null, dollar=null, line=false, block=false;
  const result=[];
  for(let i=0;i<sql.length;i++) {
    const c=sql[i], n=sql[i+1];
    if(line) { if(c==='\n') line=false; continue; }
    if(block) { if(c==='*'&&n==='/') {block=false;i++;} continue; }
    if(dollar) {if(sql.startsWith(dollar,i)){i+=dollar.length-1;dollar=null;}continue;}
    if(quote) {if(c===quote){if(n===quote)i++;else quote=null;}continue;}
    if(c==='-'&&n==='-'){line=true;i++;continue;}
    if(c==='/'&&n==='*'){block=true;i++;continue;}
    if(c==='\''||c==='"'){quote=c;continue;}
    if(c==='$'){const m=sql.slice(i).match(/^\$[A-Za-z_0-9]*\$/);if(m){dollar=m[0];i+=dollar.length-1;continue;}}
    if(c===';'){const s=sql.slice(start,i+1).trim();if(s)result.push(s);start=i+1;}
  }
  const tail=sql.slice(start).trim();if(tail&&!/^--[^\n]*$/.test(tail))result.push(tail);
  return result;
}
const tableNames = migrations.flatMap(m => [...m.sql.matchAll(/CREATE TABLE "([^"]+)"/g)].map(x=>x[1]));
const functionNames = ['noro_commerce_immutable','commerce_signal_protect_history','noro_commerce_assessment_immutable'];
const deny = tableNames.map(t=>`REVOKE ALL ON TABLE "${t}" FROM PUBLIC, anon, authenticated;`).concat(functionNames.map(f=>`REVOKE ALL ON FUNCTION "${f}"() FROM PUBLIC, anon, authenticated;`)).join('\n');
const hardening = `
ALTER TABLE "NoroDataCommerceProduct" ADD CONSTRAINT "commerce_product_tenant_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
ALTER TABLE "NoroDataCommerceSnapshot" ADD CONSTRAINT "commerce_snapshot_tenant_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
ALTER TABLE "NoroDataCommerceEvidence" ADD CONSTRAINT "commerce_evidence_tenant_snapshot_fk" FOREIGN KEY ("snapshotId","accountId","storeId") REFERENCES "NoroDataCommerceSnapshot"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceCrawlLease" ADD CONSTRAINT "commerce_lease_tenant_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
CREATE UNIQUE INDEX "commerce_job_tenant_identity" ON "NoroDataCommerceJob"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceAttempt" ADD CONSTRAINT "commerce_attempt_tenant_job_fk" FOREIGN KEY ("jobId","accountId","storeId") REFERENCES "NoroDataCommerceJob"("id","accountId","storeId");
CREATE UNIQUE INDEX "commerce_signal_tenant_identity" ON "NoroDataCommerceSignal"("signalId","accountId","storeId");
ALTER TABLE "NoroDataCommerceSignal" ADD CONSTRAINT "commerce_signal_tenant_supersedes_fk" FOREIGN KEY ("supersedesId","accountId","storeId") REFERENCES "NoroDataCommerceSignal"("signalId","accountId","storeId");
`;
const packageSql = `-- Approval-required package. No application startup executes this file.\nBEGIN;\nSET LOCAL lock_timeout = '5s';\nSET LOCAL statement_timeout = '60s';\nDO $$ BEGIN\n IF to_regclass('public."NoroDataEntity"') IS NULL THEN RAISE EXCEPTION 'Missing NoroDataEntity dependency'; END IF;\n IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'NoroDataCommerce%') THEN RAISE EXCEPTION 'Commerce schema already present: manual reconciliation required'; END IF;\nEND $$;\n${migrations.map(m=>`-- ${m.name}\n${m.sql}`).join('\n')}\n${hardening}\n${deny}\nCOMMIT;\n`;
async function run() {
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'commerce-migration.sql'),packageSql);
  const baselinePath=process.env.NORO_REHEARSAL_BASELINE_SQL;
  if(!baselinePath)throw Error('NORO_REHEARSAL_BASELINE_SQL is required');
  const baseline=fs.readFileSync(baselinePath,'utf8');
  const url=process.env.NORO_REHEARSAL_DATABASE_URL;
  const parsed=new URL(url);
  if(parsed.hostname!=='127.0.0.1'||parsed.port!=='55438'||parsed.pathname!=='/postgres')throw Error('Refusing non-isolated database');
  const prisma=new PrismaClient({datasources:{db:{url}}});
  const checks=[];
  const check=(name,pass,details={})=>{checks.push({name,pass,...details});if(!pass)throw Error(`check_failed:${name}`);};
  const exec=async(db,sql)=>{for(const s of split(sql))await db.$executeRawUnsafe(s);};
  const schemaHash=async(db)=>hash(JSON.stringify(await db.$queryRawUnsafe(`SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='rehearsal2' AND table_name NOT LIKE 'NoroDataCommerce%' ORDER BY table_name,ordinal_position`)));
  try {
    // Dedicated disposable schemas; do not connect to the existing corpus cluster.
    await prisma.$executeRawUnsafe('CREATE SCHEMA rehearsal2');
    await prisma.$executeRawUnsafe('CREATE SCHEMA restored2');
    await prisma.$executeRawUnsafe("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;");
    await prisma.$executeRawUnsafe("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;");
    await prisma.$executeRawUnsafe('GRANT USAGE ON SCHEMA rehearsal2 TO anon, authenticated');
    await prisma.$executeRawUnsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA rehearsal2 GRANT ALL ON TABLES TO anon, authenticated');
    await prisma.$executeRawUnsafe('SET search_path TO rehearsal2');
    // Prisma SQL references public explicitly; map only baseline schema qualifier to disposable schema.
    await exec(prisma,baseline.replaceAll('"public".','"rehearsal2".'));
    await prisma.$executeRawUnsafe('CREATE TABLE "LaunchBackupSentinel" (id TEXT PRIMARY KEY, payload JSONB NOT NULL)');
    await prisma.$executeRawUnsafe(`INSERT INTO "LaunchBackupSentinel" VALUES ('baseline', '{"testOnly":true,"productionData":false}')`);
    const original = await schemaHash(prisma);
    const backup={baselineSqlHash:hash(baseline),rows:await prisma.$queryRawUnsafe('SELECT * FROM "LaunchBackupSentinel" ORDER BY id')};
    fs.writeFileSync(path.join(out,'commerce-rehearsal-backup.json'),JSON.stringify(backup,null,2));
    // Transactions are all-or-nothing; production uses public, rehearsal uses its dedicated schema.
    const sql=packageSql.replaceAll("'public.","'rehearsal2.").replaceAll("table_schema='public'","table_schema='rehearsal2'");
    await prisma.$transaction(async tx=>{await tx.$executeRawUnsafe('SET LOCAL search_path TO rehearsal2');for(const s of split(sql).filter(s=>!['BEGIN;','COMMIT;'].includes(s)))await tx.$executeRawUnsafe(s);},{timeout:120000});
    const tables=await prisma.$queryRawUnsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='rehearsal2' AND table_name LIKE 'NoroDataCommerce%' ORDER BY table_name`);
    check('all_15_commerce_tables_created',tables.length===15,{count:tables.length});
    const legacyAfter=await schemaHash(prisma);
    check('legacy_schema_preserved',original===legacyAfter);
    const indexes=await prisma.$queryRawUnsafe(`SELECT indexname FROM pg_indexes WHERE schemaname='rehearsal2' AND tablename LIKE 'NoroDataCommerce%'`);
    const constraints=await prisma.$queryRawUnsafe(`SELECT conname,contype FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='rehearsal2' AND conname LIKE 'commerce%'`);
    check('commerce_indexes_and_constraints_present',indexes.length===46&&constraints.length===18,{indexes:indexes.length,constraints:constraints.length});
    const expectReject=async(name,query,args=[],code)=>{let caught;try{await prisma.$executeRawUnsafe(query,...args);}catch(e){caught=e;}check(name,!!caught&&(!code||String(caught.meta?.code)===code),{postgresCode:caught?.meta?.code||null});};
    await prisma.$executeRawUnsafe(`INSERT INTO "NoroDataCommerceStore" (id,"accountId",domain,name,"sourceUrl",current,"updatedAt","canonicalDomain","monitoringStatus") VALUES ('a','tenant-a','a.test','test-only','https://a.test','{}',NOW(),'a.test','PAUSED'), ('b','tenant-b','b.test','test-only','https://b.test','{}',NOW(),'b.test','PAUSED')`);
    await expectReject('cross_tenant_job_rejected',`INSERT INTO "NoroDataCommerceJob" (id,"accountId","storeId","dueAt") VALUES ('bad','tenant-b','a',NOW())`,[],'23503');
    await expectReject('cross_tenant_product_rejected',`INSERT INTO "NoroDataCommerceProduct" (id,"accountId","storeId","sourceId",title,category,currency,price,current) VALUES ('cross-product','tenant-b','a','1','fixture','',NULL,NULL,'{}')`,[],'23503');
    await expectReject('duplicate_canonical_store_rejected',`INSERT INTO "NoroDataCommerceStore" (id,"accountId",domain,name,"sourceUrl",current,"updatedAt","canonicalDomain") VALUES ('dup','tenant-a','www.a.test','test-only','https://a.test','{}',NOW(),'a.test')`,[],'23505');
    await prisma.$executeRawUnsafe(`INSERT INTO "NoroDataCommerceSnapshot" (id,"accountId","storeId","observedAt",complete,catalog,changes,completeness) VALUES ('snap-a','tenant-a','a',NOW(),false,'{}','[]','PARTIAL')`);
    await expectReject('immutable_snapshot_update_rejected',`UPDATE "NoroDataCommerceSnapshot" SET complete=true WHERE id='snap-a'`);
    await expectReject('invalid_currency_pair_rejected',`INSERT INTO "NoroDataCommerceProduct" (id,"accountId","storeId","sourceId",title,category,currency,price,current) VALUES ('price-bad','tenant-a','a','1','fixture','','USD',NULL,'{}')`,[],'23514');
    for(const role of ['anon','authenticated']) {
      const perms=await prisma.$queryRawUnsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='rehearsal2' AND table_name LIKE 'NoroDataCommerce%' AND has_table_privilege($1, quote_ident(table_schema)||'.'||quote_ident(table_name), 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')`,role);
      check(`${role}_commerce_privileges_denied`,perms.length===0);
      await prisma.$executeRawUnsafe(`SET ROLE ${role}`);
      await expectReject(`${role}_actual_select_denied`,'SELECT * FROM "NoroDataCommerceStore"',[],'42501');
      await prisma.$executeRawUnsafe('RESET ROLE');
    }
    // Restore baseline into a separate target rather than destructive DROP rollback.
    await prisma.$executeRawUnsafe('SET search_path TO restored2');
    await exec(prisma,baseline.replaceAll('"public".','"restored2".'));
    await prisma.$executeRawUnsafe('CREATE TABLE "LaunchBackupSentinel" (id TEXT PRIMARY KEY, payload JSONB NOT NULL)');
    for(const row of backup.rows)await prisma.$executeRawUnsafe('INSERT INTO "LaunchBackupSentinel" VALUES ($1,$2::jsonb)',row.id,JSON.stringify(row.payload));
    const restored=await prisma.$queryRawUnsafe('SELECT * FROM "LaunchBackupSentinel" ORDER BY id');
    check('local_backup_restore_rows_identical',hash(JSON.stringify(restored))===hash(JSON.stringify(backup.rows)));
    const missing=await prisma.$queryRawUnsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='restored2' AND table_name LIKE 'NoroDataCommerce%'`);
    check('restored_baseline_has_no_commerce_tables',missing.length===0);
    const result={status:'VERIFIED_LOCAL_REHEARSAL',classification:'SYNTHETIC_SCHEMA_REHEARSAL_NOT_PRODUCTION_DATA',executedAt:new Date().toISOString(),migrations:migrations.map(m=>({name:m.name,sha256:hash(m.sql)})),packageSha256:hash(packageSql),baselineSqlSha256:hash(baseline),checks,tables:tables.map(t=>t.table_name),productionChanged:false,productionBackupVerified:false,productionApprovalReceived:false,productionMigrationReady:false,blockers:['Production backup/PITR and restore target must be verified separately','Runtime database role/grants must be confirmed before approval','Import requires explicit target corpus tenancy/publication policy; no private benchmark accounts may be copied']};
    fs.writeFileSync(path.join(out,'commerce-migration-rehearsal.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify({status:result.status,checks:checks.length,tables:tables.length,productionChanged:false}));
  } finally {await prisma.$disconnect();}
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
