#!/usr/bin/env node
/**
 * Import IRS Exempt Organizations Business Master File (EO BMF) into NoroRegistryCompany.
 * Scratch DB only. US federal tax data — public domain / no copyright on US government works.
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-irs-eo-bmf.mjs --dir=/tmp/noro-registry-data/new-sources/irs-eo --limit=50000
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-irs-eo-bmf.mjs --file=/path/eo_ca.csv --dry-run --limit=20
 *
 * companyNumber = EIN (9 digits). jurisdiction = STATE. sourceCode = us_irs_eo.
 * Does not write contacts (BMF has no email/phone/web).
 */
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename } from "node:path";
import pg from "pg";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const m = a.replace(/^--/, "").split("=");
    return [m[0], m[1] ?? "true"];
  }),
);

const dry = args.has("dry-run");
const limit = args.has("limit") ? Number(args.get("limit")) : Infinity;
const file = args.get("file");
const dir = args.get("dir");
const batchSize = Math.max(1, Number(args.get("batch-size") || 100));
const snapshotDate = args.get("snapshot-date") || new Date().toISOString().slice(0, 10);
const retrievedAt = args.get("retrieved-at") || snapshotDate;
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");

const SOURCE = {
  code: "us_irs_eo",
  licenceId: "us-irs-eo-bmf-public-domain",
  licenceClass: "APPROVED",
  label: "IRS Exempt Organizations Business Master File (EO BMF)",
  sourceUrl: "https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf",
  tags: ["irs_eo_bmf", "public_domain", "federal"],
};

function dbUrl() {
  if (process.env.REGISTRY_DATABASE_URL) return process.env.REGISTRY_DATABASE_URL;
  throw new Error("Set REGISTRY_DATABASE_URL (scratch DB only).");
}

function norm(n) {
  return String(n || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\(THE\)|^THE\s+/g, " ")
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED|LLP|LP|FOUNDATION|TRUST|ASSOC|ASSOCIATION)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function statusFromCode(code) {
  const c = String(code || "").padStart(2, "0");
  // IRS STATUS: 01 = unconditional exemption (common active)
  if (c === "01") return "Exempt";
  if (c === "02") return "Suspended";
  return `Status_${c}`;
}

function mapRow(headers, cols) {
  const get = (k) => {
    const i = headers.findIndex((h) => String(h).trim() === k);
    return i >= 0 ? String(cols[i] ?? "").trim() : "";
  };
  const ein = get("EIN").replace(/\D/g, "");
  const name = get("NAME");
  const state = get("STATE").toUpperCase();
  if (!ein || ein.length !== 9 || !name || !state) return null;
  return {
    jurisdiction: state,
    companyNumber: ein,
    legalName: name,
    nameNormalised: norm(name),
    status: statusFromCode(get("STATUS")),
    companyType: get("SUBSECTION") ? `501(c)(${get("SUBSECTION").replace(/^0+/, "") || get("SUBSECTION")})` : "ExemptOrg",
    incorporationDate: null,
    registeredAddress: {
      line1: get("STREET"),
      postTown: get("CITY"),
      region: state,
      postcode: get("ZIP").slice(0, 10),
      country: "US",
      careOf: get("ICO") || undefined,
    },
    facts: {
      ein,
      subsection: get("SUBSECTION") || null,
      affiliation: get("AFFILIATION") || null,
      classification: get("CLASSIFICATION") || null,
      ruling: get("RULING") || null,
      foundation: get("FOUNDATION") || null,
      organization: get("ORGANIZATION") || null,
      ntee: get("NTEE_CD") || null,
      assetAmt: get("ASSET_AMT") || null,
      incomeAmt: get("INCOME_AMT") || null,
      revenueAmt: get("REVENUE_AMT") || null,
      sortName: get("SORT_NAME") || null,
      usageRestrictions: `${SOURCE.licenceClass}: ${SOURCE.licenceId}`,
      retrievedAt,
      datasetDate: snapshotDate,
    },
  };
}

function rowId(jurisdiction, companyNumber) {
  return createHash("sha256").update(`${SOURCE.code}:${jurisdiction}:${companyNumber}`).digest("hex").slice(0, 32);
}

async function upsertBatch(client, mapped) {
  if (!mapped.length) return { inserted: 0, updated: 0, crossSourceConflicts: 0 };
  // Detect existing keys from other sources so we never overwrite them
  const keys = mapped.map((m) => [m.jurisdiction, m.companyNumber]);
  const existing = await client.query(
    `SELECT jurisdiction, "companyNumber", "sourceCode" FROM "NoroRegistryCompany"
     WHERE (jurisdiction, "companyNumber") IN (${keys.map((_, i) => `($${i * 2 + 1},$${i * 2 + 2})`).join(",")})`,
    keys.flat(),
  );
  const other = new Set(
    existing.rows.filter((r) => r.sourceCode !== SOURCE.code).map((r) => `${r.jurisdiction}|${r.companyNumber}`),
  );
  const sameSource = new Set(
    existing.rows.filter((r) => r.sourceCode === SOURCE.code).map((r) => `${r.jurisdiction}|${r.companyNumber}`),
  );
  const safe = mapped.filter((m) => !other.has(`${m.jurisdiction}|${m.companyNumber}`));
  const crossSourceConflicts = mapped.length - safe.length;
  if (!safe.length) return { inserted: 0, updated: 0, crossSourceConflicts };
  const inserted = safe.filter((m) => !sameSource.has(`${m.jurisdiction}|${m.companyNumber}`)).length;
  const updated = safe.length - inserted;

  const values = [];
  const params = [];
  let i = 1;
  for (const m of safe) {
    const id = rowId(m.jurisdiction, m.companyNumber);
    const cols = [
      id,
      m.jurisdiction,
      m.companyNumber,
      m.legalName,
      m.nameNormalised,
      m.status,
      m.companyType,
      m.incorporationDate,
      JSON.stringify(m.registeredAddress),
      JSON.stringify(m.facts),
      "{}",
      true,
      SOURCE.label,
      SOURCE.sourceUrl,
      SOURCE.licenceId,
      snapshotDate,
      SOURCE.tags,
      "US",
      SOURCE.code,
      m.companyNumber,
      new Date(),
      "active",
      new Date(),
    ];
    values.push(`(${cols.map(() => `$${i++}`).join(",")})`);
    params.push(...cols);
  }
  await client.query(
    `INSERT INTO "NoroRegistryCompany" (
      id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
      "incorporationDate", "registeredAddress", facts, flags, "inConservative", source, "sourceUrl",
      "licenceId", "snapshotDate", "datasetTags", country, "sourceCode", "sourceRecordId",
      "lastSeenAt", "recordStatus", "updatedAt"
    ) VALUES ${values.join(",")}
    ON CONFLICT (jurisdiction, "companyNumber") DO UPDATE SET
      "legalName" = EXCLUDED."legalName",
      "nameNormalised" = EXCLUDED."nameNormalised",
      status = EXCLUDED.status,
      "companyType" = EXCLUDED."companyType",
      "registeredAddress" = EXCLUDED."registeredAddress",
      facts = EXCLUDED.facts,
      "lastSeenAt" = EXCLUDED."lastSeenAt",
      "updatedAt" = EXCLUDED."updatedAt"
    WHERE "NoroRegistryCompany"."sourceCode" = EXCLUDED."sourceCode"`,
    params,
  );
  return { inserted, updated, crossSourceConflicts };
}

async function processFile(client, path, metrics) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let headers = null;
  let batch = [];
  for await (const line of rl) {
    if (metrics.processed >= limit) break;
    if (!headers) {
      headers = parseCsvLine(line).map((h) => h.trim());
      continue;
    }
    const m = mapRow(headers, parseCsvLine(line));
    if (!m) {
      metrics.rejected++;
      continue;
    }
    metrics.processed++;
    if (dry) {
      if (metrics.processed <= 3) metrics.sample.push({ companyNumber: m.companyNumber, legalName: m.legalName, jurisdiction: m.jurisdiction });
      continue;
    }
    batch.push(m);
    if (batch.length >= batchSize) {
      const r = await upsertBatch(client, batch);
      metrics.inserted += r.inserted;
      metrics.updated += r.updated;
      metrics.duplicatesSkipped += r.crossSourceConflicts || 0;
      batch = [];
      if (metrics.processed % 10000 === 0) {
        console.log(JSON.stringify({ progress: "irs-eo", file: basename(path), processed: metrics.processed, inserted: metrics.inserted, updated: metrics.updated, crossSource: metrics.duplicatesSkipped }));
      }
    }
  }
  if (batch.length && !dry) {
    const r = await upsertBatch(client, batch);
    metrics.inserted += r.inserted;
    metrics.updated += r.updated;
    metrics.duplicatesSkipped += r.crossSourceConflicts || 0;
  }
}

async function main() {
  if (SOURCE.licenceClass !== "APPROVED") throw new Error("refusing non-APPROVED source");
  mkdirSync(checkpointDir, { recursive: true });
  const files = [];
  if (file) files.push(resolve(file));
  else if (dir) {
    const d = resolve(dir);
    files.push(
      ...readdirSync(d)
        .filter((f) => /^eo_[a-z]{2}\.csv$/i.test(f))
        .sort()
        .map((f) => resolve(d, f)),
    );
  } else {
    throw new Error("Provide --file=… or --dir=…");
  }
  if (!files.length) throw new Error("No eo_XX.csv files found");

  const metrics = {
    source: SOURCE.code,
    licenceId: SOURCE.licenceId,
    licenceClass: SOURCE.licenceClass,
    files: files.map((f) => basename(f)),
    limit,
    dry,
    processed: 0,
    inserted: 0,
    updated: 0,
    duplicatesSkipped: 0,
    rejected: 0,
    sample: [],
    startedAt: new Date().toISOString(),
  };

  let client = null;
  if (!dry) {
    client = new pg.Client({ connectionString: dbUrl() });
    await client.connect();
  }
  try {
    for (const f of files) {
      if (!existsSync(f)) throw new Error(`missing ${f}`);
      if (metrics.processed >= limit) break;
      console.log(JSON.stringify({ phase: "file", file: basename(f) }));
      await processFile(client, f, metrics);
    }
  } finally {
    if (client) await client.end();
  }

  metrics.finishedAt = new Date().toISOString();
  const out = resolve(checkpointDir, "irs-eo-bmf-metrics.json");
  writeFileSync(out, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
  console.log("metrics", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
