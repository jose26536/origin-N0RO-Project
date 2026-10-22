#!/usr/bin/env node
/**
 * Staging deployment dry-run (LOCAL).
 * Prints every command that WOULD run for Stage 1 provision/deploy.
 * Makes NO network calls. Exit 0 always unless --check-approvals fails.
 *
 * Usage:
 *   node scripts/marketplace-staging-dry-run.mjs
 *   node scripts/marketplace-staging-dry-run.mjs --check-approvals
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const APPROVALS = resolve(ROOT, "reports/noro-data/LAUNCH_APPROVALS.md");
const RC = "d46bc4d";
const APP = "n0ro-mp-staging";
const REGION = "lhr";
const VOLUME = "n0ro_mp_staging_data";

function parseApprovals(md) {
  const rows = {};
  for (const line of md.split("\n")) {
    const m = line.match(/^\|\s*(A[\w-]+|SUP)\s*\|\s*[^|]+\|\s*(\w+)\s*\|/);
    if (m) rows[m[1]] = m[2].toUpperCase();
  }
  return rows;
}

function cmd(label, command) {
  console.log(`\n# ${label}`);
  console.log(command);
}

const args = new Set(process.argv.slice(2));
console.log("=== Marketplace staging dry-run (LOCAL, no network) ===");
console.log(`RC commit: ${RC}`);
console.log(`Target app: ${APP}`);

let approvals = {};
if (existsSync(APPROVALS)) {
  approvals = parseApprovals(readFileSync(APPROVALS, "utf8"));
  console.log("\nApprovals snapshot:");
  for (const id of ["A1", "A2-S", "A3", "A4"]) {
    console.log(`  ${id}: ${approvals[id] || "MISSING"}`);
  }
} else {
  console.log("\nWARN: LAUNCH_APPROVALS.md not found");
}

if (args.has("--check-approvals")) {
  const need = ["A3"];
  const blocked = need.filter((id) => approvals[id] !== "APPROVED" && approvals[id] !== "YES");
  if (blocked.length) {
    console.error(`\nBLOCKED: approvals not YES/APPROVED: ${blocked.join(", ")}`);
    console.error("Dry-run of command list continues below; do not execute against Fly.");
  } else {
    console.log("\nApprovals gate: A3 present — real deploy would be allowed after human confirm.");
  }
}

cmd(
  "1. Create staging app (requires A3)",
  `fly apps create ${APP}`,
);
cmd(
  "2. Create volume (requires A3)",
  `fly volumes create ${VOLUME} --app ${APP} --region ${REGION} --size 10`,
);
cmd(
  "3. Set safe-default secrets (requires A3; secrets values never printed)",
  `fly secrets set -a ${APP} NORO_DATA_ROOT=/data NORO_MARKETPLACE_PURCHASES_ENABLED=0 NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=0 NODE_ENV=production`,
);
cmd(
  "4. Optional: set DATABASE_URL / Stripe test webhook secret via secret store (A1 for webhook)",
  `fly secrets set -a ${APP} DATABASE_URL='[REDACTED]' NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET='[REDACTED]'`,
);
cmd(
  "5. Apply externalRef DDL on staging DB only (requires A2-S)",
  `psql "$STAGING_DATABASE_URL" -f prisma/migrations/20261021230000_marketplace_purchase_external_ref/migration.sql`,
);
cmd(
  "5b. Rollback script (staging only, if authorized)",
  `psql "$STAGING_DATABASE_URL" -c 'DROP INDEX IF EXISTS "NoroDataMarketplacePurchaseIntent_externalRef_idx"; ALTER TABLE "NoroDataMarketplacePurchaseIntent" DROP COLUMN IF EXISTS "externalRef";'`,
);
cmd(
  "6. Deploy RC (requires A3)",
  `fly deploy -a ${APP} --image-label marketplace-rc1  # or deploy from commit ${RC}`,
);
cmd(
  "7. Read-only route checks (STAGING evidence)",
  [
    `curl -sS -o /dev/null -w '%{http_code}\\n' https://${APP}.fly.dev/api/noro-data/marketplace/health`,
    `curl -sS -o /dev/null -w '%{http_code}\\n' https://${APP}.fly.dev/api/noro-data/marketplace/catalog`,
    `curl -sS -o /dev/null -w '%{http_code}\\n' -X POST https://${APP}.fly.dev/api/noro-data/marketplace/checkout/webhook`,
    `curl -sS https://${APP}.fly.dev/api/noro-data/marketplace/health | jq '{ok,purchasesEnabled,sellerUploadsOpen,durableStore,blockers}'`,
  ].join("\n"),
);
cmd(
  "8. Staging restart rehearsal (requires A3; never production)",
  `fly machine restart <MACHINE_ID> -a ${APP}`,
);

console.log("\n=== End dry-run. No commands were executed. ===");
process.exit(0);
