import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";

/* eslint-disable @typescript-eslint/no-require-imports -- CJS migration selector script under test */
const {
  migrationFiles,
  migrationsForStartup,
  shouldRequireMarketplaceSchema,
  modelsForSchemaCheck,
} = require("../../../scripts/apply-noro-data-sql.js") as {
  migrationFiles(dir: string): string[];
  migrationsForStartup(files: string[], args: string[]): string[];
  shouldRequireMarketplaceSchema(present: Set<string>, env?: NodeJS.ProcessEnv): boolean;
  modelsForSchemaCheck(present: Set<string>, env?: NodeJS.ProcessEnv): { name: string }[];
};
/* eslint-enable @typescript-eslint/no-require-imports */

it("includes Verify's differently named migration and billing receipts", () => {
  const files = migrationFiles("prisma/migrations");
  assert.ok(files.some((p) => p.includes("noro_verify_entitlement")));
  assert.ok(files.some((p) => p.includes("noro_data_billing_safety")));
  assert.ok(files.some((p) => p.includes("noro_data_marketplace")));
});

it("fails closed instead of silently skipping an unclassified NORO migration", () => {
  const root = mkdtempSync(join(tmpdir(), "noro-migration-selection-"));
  const dir = join(root, "20260929000000_noro_new_billing");
  mkdirSync(dir);
  writeFileSync(join(dir, "migration.sql"), "SELECT 1;");
  assert.throws(() => migrationFiles(root), /unclassified_noro_migration/);
});

it("release startup checks compatibility without executing any migration SQL", () => {
  assert.deepEqual(migrationsForStartup(["existing.sql"], ["--check-only"]), []);
  assert.match(readFileSync("scripts/noro-start.sh", "utf8"), /apply-noro-data-sql\.js --check-only/);
});
it("explicit migration command retains its existing migration selection", () => {
  assert.deepEqual(migrationsForStartup(["existing.sql"], []), ["existing.sql"]);
});

it("does not require marketplace schema before tables exist (safe merge/boot)", () => {
  const present = new Set<string>(["NoroDataAccount.id"]);
  assert.equal(shouldRequireMarketplaceSchema(present, {}), false);
  const models = modelsForSchemaCheck(present, {});
  assert.equal(models.some((m) => /^NoroDataMarketplace/.test(m.name)), false);
});

it("requires marketplace schema once profile table exists or flag is set", () => {
  assert.equal(
    shouldRequireMarketplaceSchema(new Set(["NoroDataMarketplaceProfile.id"]), {}),
    true,
  );
  assert.equal(
    shouldRequireMarketplaceSchema(new Set(), { NORO_MARKETPLACE_SCHEMA_REQUIRED: "1" }),
    true,
  );
  const models = modelsForSchemaCheck(new Set(["NoroDataMarketplaceProfile.id"]), {});
  assert.ok(models.some((m) => m.name === "NoroDataMarketplaceProfile"));
});

it("marketplace models enter the required set only after rollout signal", () => {
  const before = modelsForSchemaCheck(new Set(["NoroDataAccount.id"]), {});
  assert.equal(before.some((m) => /^NoroDataMarketplace/.test(m.name)), false);
  const after = modelsForSchemaCheck(new Set(["NoroDataMarketplaceProfile.id"]), {});
  assert.ok(after.some((m) => m.name === "NoroDataMarketplaceDataset"));
  assert.ok(after.some((m) => m.name === "NoroDataMarketplaceAudit"));
});
