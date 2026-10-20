#!/usr/bin/env node
/**
 * Additive NoroData DDL via PrismaClient (same DATABASE_URL as the app).
 * Prisma 6 `db execute` + prisma.config.ts is unreliable on Fly.
 * Never prints connection strings.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const { PrismaClient, Prisma } = require("@prisma/client");

function splitSql(sql) {
  const statements = [];
  let buf = "";
  let inDo = false;
  for (const line of sql.split("\n")) {
    const trimmed = line.trim();
    if (!inDo && (trimmed === "" || trimmed.startsWith("--"))) continue;
    if (/^DO\s+\$\$/.test(trimmed)) inDo = true;
    buf += `${line}\n`;
    if (inDo && /END\s+\$\$;?\s*$/.test(trimmed)) {
      statements.push(buf.trim());
      buf = "";
      inDo = false;
      continue;
    }
    if (!inDo && trimmed.endsWith(";")) {
      statements.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) statements.push(buf.trim());
  return statements;
}

function migrationFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({ name: d.name, file: path.join(dir, d.name, "migration.sql") }))
    .filter(({ name, file }) => {
      if (!fs.existsSync(file)) {
        if (/^\d+_noro_/.test(name)) throw new Error(`missing_migration:${name}`);
        return false;
      }
      // Select by affected schema, not a filename substring. Verify alters NoroDataAccount.
      const sql = fs.readFileSync(file, "utf8");
      // Local/scratch registry corpus (NoroRegistry*) must never block production boot or alter prod DB.
      if (/"NoroRegistry/i.test(sql) && !/(?:CREATE TABLE(?: IF NOT EXISTS)?|ALTER TABLE)\s+"Noro(?:Data|Owned)/i.test(sql)) {
        return false;
      }
      const applies = /(?:CREATE TABLE(?: IF NOT EXISTS)?|ALTER TABLE)\s+"Noro(?:Data|Owned)/i.test(sql);
      if (/^\d+_noro_/.test(name) && !applies) throw new Error(`unclassified_noro_migration:${name}`);
      return applies;
    })
    .map(({ file }) => file).sort();
}

function migrationsForStartup(files, args) {
  return args.includes("--check-only") ? [] : files;
}

/**
 * Marketplace tables ship in schema.prisma before production DDL is applied.
 * Do not fail Fly --check-only boot until the feature is rolled out:
 * - require marketplace models if NoroDataMarketplaceProfile exists, or
 * - NORO_MARKETPLACE_SCHEMA_REQUIRED=1 forces the check (post-migration).
 */
function shouldRequireMarketplaceSchema(presentColumns, env = process.env) {
  if (env.NORO_MARKETPLACE_SCHEMA_REQUIRED === "1") return true;
  return presentColumns.has("NoroDataMarketplaceProfile.id");
}

function modelsForSchemaCheck(presentColumns, env = process.env) {
  const all = Prisma.dmmf.datamodel.models.filter((m) => /^Noro(Data|Owned)/.test(m.name));
  const requireMarketplace = shouldRequireMarketplaceSchema(presentColumns, env);
  return all.filter((m) => {
    if (!/^NoroDataMarketplace/.test(m.name)) return true;
    return requireMarketplace;
  });
}

function assertRequiredSchema(presentColumns, env = process.env) {
  const requireMarketplace = shouldRequireMarketplaceSchema(presentColumns, env);
  if (!requireMarketplace) {
    console.log("[noro-data-sql] marketplace schema optional (tables absent); skipping NoroDataMarketplace* checks");
  }
  for (const model of modelsForSchemaCheck(presentColumns, env)) {
    for (const field of model.fields.filter((f) => f.kind !== "object")) {
      if (!presentColumns.has(`${model.dbName || model.name}.${field.dbName || field.name}`)) {
        throw new Error(`required_schema_missing:${model.name}.${field.name}`);
      }
    }
  }
}

async function main() {
  const dir = path.join(__dirname, "..", "prisma/migrations");
  const files = migrationFiles(dir);
  if (files.length === 0) {
    console.error("[noro-data-sql] migration file missing");
    process.exit(1);
  }
  // Use the same DATABASE_URL as the Next.js Prisma client (Fly pooler).
  // NORO_MIGRATE_DATABASE_URL on n0ro authenticates as `postgres` and fails.
  if (!process.env.DATABASE_URL) {
    console.error("[noro-data-sql] DATABASE_URL unset");
    process.exit(1);
  }
  // Use the app's pooler settings so transaction pooling cannot lose prepared statements.
  const { normalizePrismaDatabaseUrl } = require("../src/lib/noro-data/database-url.ts");
  const prisma = new PrismaClient({ datasources: { db: {
    url: normalizePrismaDatabaseUrl(process.env.DATABASE_URL),
  } } });
  try {
    // Release boots may validate existing schema without executing any DDL.
    for (const file of migrationsForStartup(files, process.argv)) {
      const sql = fs.readFileSync(file, "utf8");
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
        for (const stmt of splitSql(sql)) await tx.$executeRawUnsafe(stmt);
      }, { timeout: 60000 });
      console.log("[noro-data-sql] applied", path.basename(path.dirname(file)));
    }
    const columns = await prisma.$queryRawUnsafe("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'");
    const present = new Set(columns.map((c) => `${c.table_name}.${c.column_name}`));
    assertRequiredSchema(present);
    const tables = await prisma.$queryRawUnsafe(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND (tablename LIKE 'NoroData%' OR tablename LIKE 'NoroOwned%') ORDER BY 1",
    );
    console.log(
      "[noro-data-sql] tables",
      tables.map((t) => t.tablename).join(","),
    );
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = {
  splitSql,
  migrationFiles,
  migrationsForStartup,
  shouldRequireMarketplaceSchema,
  modelsForSchemaCheck,
  assertRequiredSchema,
};
if (require.main === module) main().catch((err) => {
  // Prisma messages may contain connection details. Emit a code, never the raw message.
  console.error("[noro-data-sql] fail", err.code || err.name);
  process.exit(1);
});
