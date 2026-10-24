import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

/**
 * Isolated loopback Postgres for marketplace persistence tests only.
 * Never points at production. Skipped when unset.
 */
export const marketplaceTestDatabaseUrl = process.env.NORO_MARKETPLACE_TEST_DATABASE_URL?.trim();

export function assertMarketplaceTestDatabaseUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("NORO_MARKETPLACE_TEST_DATABASE_URL must be a valid URL");
  }
  if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
    throw new Error("Marketplace persistence tests require an isolated loopback database");
  }
  if (!/marketplace/i.test(parsed.pathname)) {
    throw new Error("Marketplace test database name must include 'marketplace'");
  }
}

export function createMarketplaceTestClient(): PrismaClient {
  if (!marketplaceTestDatabaseUrl) {
    throw new Error("NORO_MARKETPLACE_TEST_DATABASE_URL unset");
  }
  assertMarketplaceTestDatabaseUrl(marketplaceTestDatabaseUrl);
  return new PrismaClient({
    datasources: { db: { url: marketplaceTestDatabaseUrl } },
    log: ["error"],
  });
}

/** Split SQL into statements, preserving DO $$ … END $$; blocks (same rules as apply-noro-data-sql.js). */
function splitSql(sql: string): string[] {
  const statements: string[] = [];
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

/** Apply marketplace migration SQL only (additive IF NOT EXISTS). Local/test use. */
export async function applyMarketplaceMigration(db: PrismaClient): Promise<void> {
  const files = [
    "prisma/migrations/20261019233000_noro_data_marketplace/migration.sql",
    "prisma/migrations/20261021230000_marketplace_purchase_external_ref/migration.sql",
  ];
  for (const rel of files) {
    const file = path.join(process.cwd(), rel);
    const sql = readFileSync(file, "utf8");
    for (const stmt of splitSql(sql)) {
      await db.$executeRawUnsafe(stmt);
    }
  }
}

/** Wipe marketplace tables between tests (local test DB only). */
export async function resetMarketplaceTables(db: PrismaClient): Promise<void> {
  await db.$executeRawUnsafe(`
    TRUNCATE TABLE
      "NoroDataMarketplacePurchaseIntent",
      "NoroDataMarketplaceAudit",
      "NoroDataMarketplaceEvidence",
      "NoroDataMarketplaceScanReport",
      "NoroDataMarketplaceImport",
      "NoroDataMarketplaceDataset",
      "NoroDataMarketplaceProfile"
    RESTART IDENTITY CASCADE
  `);
}
