#!/usr/bin/env node
/**
 * Additive NoroData DDL via PrismaClient (same DATABASE_URL as the app).
 * Prisma 6 `db execute` + prisma.config.ts is unreliable on Fly.
 * Never prints connection strings.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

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

async function main() {
  const dir = path.join(__dirname, "..", "prisma/migrations");
  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (d.name.includes("noro_data") || d.name.includes("noro_owned")))
    .map((d) => path.join(dir, d.name, "migration.sql"))
    .filter((f) => fs.existsSync(f))
    .sort();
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
  const prisma = new PrismaClient();
  try {
    for (const file of files) {
      const sql = fs.readFileSync(file, "utf8");
      for (const stmt of splitSql(sql)) {
        await prisma.$executeRawUnsafe(stmt);
      }
    }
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

main().catch((err) => {
  console.error("[noro-data-sql] fail", err.name, String(err.message || err).slice(0, 180));
  process.exit(1);
});
