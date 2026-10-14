import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { migrationFiles } = require("../../../scripts/apply-noro-data-sql.js") as { migrationFiles(dir: string): string[] };

it("includes Verify's differently named migration and billing receipts", () => {
  const files = migrationFiles("prisma/migrations");
  assert.ok(files.some((p) => p.includes("noro_verify_entitlement")));
  assert.ok(files.some((p) => p.includes("noro_data_billing_safety")));
});

it("fails closed instead of silently skipping an unclassified NORO migration", () => {
  const root = mkdtempSync(join(tmpdir(), "noro-migration-selection-"));
  const dir = join(root, "20260929000000_noro_new_billing");
  mkdirSync(dir);
  writeFileSync(join(dir, "migration.sql"), "SELECT 1;");
  assert.throws(() => migrationFiles(root), /unclassified_noro_migration/);
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { migrationsForStartup } = require("../../../scripts/apply-noro-data-sql.js") as { migrationsForStartup(files: string[], args: string[]): string[] };
it("release startup checks compatibility without executing any migration SQL", () => {
  assert.deepEqual(migrationsForStartup(["existing.sql"], ["--check-only"]), []);
  assert.match(readFileSync("scripts/noro-start.sh", "utf8"), /apply-noro-data-sql\.js --check-only/);
});
it("explicit migration command retains its existing migration selection", () => {
  assert.deepEqual(migrationsForStartup(["existing.sql"], []), ["existing.sql"]);
});
