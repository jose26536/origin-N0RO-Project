#!/usr/bin/env node
/**
 * Import US state business registries into NoroRegistryCompany.
 * Supported: ny (NYS DOS Active Corporations via Open NY), fl (FL Sunbiz quarterly cordata).
 * Non-production only. Does not enable NORO_VERIFY_UK_REGISTRY.
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-us-state.mjs --source=ny --file=/path/active-corporations.csv
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-us-state.mjs --source=fl --dir=/path/cordata-extract --active-only
 */
import { createHash } from "node:crypto";
import {
  createReadStream, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, statSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename, join } from "node:path";
import pg from "pg";

const args = new Map(process.argv.slice(2).map((a) => {
  const m = a.replace(/^--/, "").split("=");
  return [m[0], m[1] ?? "true"];
}));
const source = String(args.get("source") || "").toLowerCase();
const dry = args.has("dry-run");
const resume = args.has("resume");
const activeOnly = args.has("active-only");
const limit = args.has("limit") ? Number(args.get("limit")) : Infinity;
const file = args.get("file");
const dir = args.get("dir");
const snapshotOverride = args.get("snapshot-date");
const retrievedAt = args.get("retrieved-at") || new Date().toISOString().slice(0, 10);
const checkpointEvery = Number(args.get("checkpoint-every") || 50_000);
const batchSize = Math.max(1, Number(args.get("batch-size") || 200));
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");

const PROFILES = {
  ny: {
    code: "us_ny",
    jurisdiction: "NY",
    label: "NYS DOS Active Corporations (Open NY snapshot)",
    licenceId: "us-ny-open-ny",
    registrationAuthority: "New York Department of State",
    sourceUrlBase: "https://apps.dos.ny.gov/publicInquiry/",
    usageRestrictions:
      "OPEN-NY ToU permits lawful commercial reuse. Dataset overview: not for legal reliance (loans/litigation/incorporation); active entities only; monthly snapshot.",
    datasetTags: ["ny_dos_active_corporations", "open_ny"],
  },
  fl: {
    code: "us_fl",
    jurisdiction: "FL",
    label: "Florida Sunbiz corporate bulk (quarterly snapshot)",
    licenceId: "us-fl-sunbiz-informational",
    registrationAuthority: "Florida Division of Corporations",
    sourceUrlBase: "https://search.sunbiz.org/Inquiry/CorporationSearch/SearchResults/EntityName/",
    usageRestrictions:
      "FL DOS free downloads for informational purposes, offered as-is. Not a certificate of status; current status may differ.",
    datasetTags: ["fl_sunbiz_cordata", "sunbiz_quarterly"],
  },
};

function dbUrl() {
  if (process.env.REGISTRY_DATABASE_URL) return process.env.REGISTRY_DATABASE_URL;
  if (process.env.REGISTRY_ALLOW_DATABASE_URL === "1" && process.env.DATABASE_URL) return process.env.DATABASE_URL;
  throw new Error("Set REGISTRY_DATABASE_URL (scratch DB).");
}

function norm(n) {
  return String(n || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\(THE\)|^THE\s+/g, " ")
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED|LLP|LP|PLC)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function checkpointPath() {
  return resolve(checkpointDir, `us-state-${source}.json`);
}

function writeCheckpoint(meta) {
  mkdirSync(checkpointDir, { recursive: true });
  writeFileSync(checkpointPath(), JSON.stringify(meta, null, 2));
}

function sha256File(path) {
  const hash = createHash("sha256");
  const rs = createReadStream(path);
  return new Promise((res, rej) => {
    rs.on("data", (c) => hash.update(c));
    rs.on("end", () => res(hash.digest("hex")));
    rs.on("error", rej);
  });
}

function parseMmDdYyyy(s) {
  const t = String(s || "").trim();
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

function parseFlDate(mmddyyyy) {
  const t = String(mmddyyyy || "").trim();
  if (!/^\d{8}$/.test(t)) return null;
  return `${t.slice(4, 8)}-${t.slice(0, 2)}-${t.slice(2, 4)}`;
}

function flSlice(line, start1, len) {
  return line.slice(start1 - 1, start1 - 1 + len).trim();
}

function mapNy(headers, cols, snapshotDate, profile) {
  const get = (name) => {
    const i = headers.findIndex((h) => h.trim() === name);
    return i >= 0 ? String(cols[i] ?? "").trim() : "";
  };
  const dosId = get("DOS ID");
  const name = get("Current Entity Name");
  if (!dosId || !name) return null;
  const addr = {
    line1: get("DOS Process Address 1") || get("Location Address 1"),
    line2: get("DOS Process Address 2") || get("Location Address 2"),
    postTown: get("DOS Process City") || get("Location City"),
    county: get("County"),
    postcode: get("DOS Process Zip") || get("Location Zip"),
    country: "US",
    state: get("DOS Process State") || get("Location State") || "NY",
  };
  return {
    id: `us_ny:${dosId}`,
    jurisdiction: profile.jurisdiction,
    companyNumber: dosId,
    legalName: name,
    nameNormalised: norm(name),
    status: "Active", // dataset is active-only
    companyType: get("Entity Type") || "Unknown",
    incorporationDate: parseMmDdYyyy(get("Initial DOS Filing Date")),
    registeredAddress: JSON.stringify(addr),
    facts: JSON.stringify({
      dosId,
      formationJurisdiction: get("Jurisdiction"),
      county: get("County"),
      usageRestrictions: profile.usageRestrictions,
      retrievedAt,
      datasetDate: snapshotDate,
    }),
    flags: "{}",
    inConservative: true,
    source: profile.label,
    sourceUrl: `https://data.ny.gov/d/n9v6-gdp6`,
    licenceId: profile.licenceId,
    snapshotDate,
    datasetTags: profile.datasetTags,
    country: "US",
    sourceCode: profile.code,
    sourceRecordId: dosId,
    recordStatus: "active",
  };
}

function mapFl(line, snapshotDate, profile) {
  if (line.length < 220) return null;
  const doc = flSlice(line, 1, 12);
  const name = flSlice(line, 13, 192);
  if (!doc || !name) return null;
  const statusCode = flSlice(line, 205, 1);
  if (activeOnly && statusCode !== "A") return { skip: true };
  const filingType = flSlice(line, 206, 15);
  const fei = flSlice(line, 481, 14).replace(/\D/g, "");
  const addr = {
    line1: flSlice(line, 221, 42),
    line2: flSlice(line, 263, 42),
    postTown: flSlice(line, 305, 28),
    postcode: flSlice(line, 335, 10),
    country: flSlice(line, 345, 2) || "US",
    state: flSlice(line, 333, 2) || "FL",
  };
  const status = statusCode === "A" ? "Active" : statusCode === "I" ? "Inactive" : statusCode || "Unknown";
  return {
    id: `us_fl:${doc}`,
    jurisdiction: profile.jurisdiction,
    companyNumber: doc,
    legalName: name,
    nameNormalised: norm(name),
    status,
    companyType: filingType || "Unknown",
    incorporationDate: parseFlDate(flSlice(line, 473, 8)),
    registeredAddress: JSON.stringify(addr),
    facts: JSON.stringify({
      documentNumber: doc,
      fei: fei || null,
      filingType,
      statusCode,
      stateCountry: flSlice(line, 504, 2),
      lastTransactionDate: parseFlDate(flSlice(line, 496, 8)),
      usageRestrictions: profile.usageRestrictions,
      retrievedAt,
      datasetDate: snapshotDate,
    }),
    flags: "{}",
    inConservative: true,
    source: profile.label,
    sourceUrl: `https://search.sunbiz.org/Inquiry/CorporationSearch/SearchResultDetail?inquirytype=EntityName&directionType=Initial&searchNameOrder=${encodeURIComponent(name.slice(0, 40))}&aggregateId=domp-${doc}-0000-0000-0000-000000000000`,
    licenceId: profile.licenceId,
    snapshotDate,
    datasetTags: profile.datasetTags,
    country: "US",
    sourceCode: profile.code,
    sourceRecordId: doc,
    recordStatus: statusCode === "A" ? "active" : statusCode === "I" ? "inactive" : "active",
  };
}

async function upsertBatch(client, batch) {
  if (!batch.length) return 0;
  const cols = 21;
  const values = [];
  const params = [];
  let p = 1;
  for (const r of batch) {
    const ph = [];
    for (let i = 0; i < cols; i++) ph.push(`$${p++}`);
    values.push(`(${ph.join(",")},NOW(),NOW())`);
    params.push(
      r.id, r.jurisdiction, r.companyNumber, r.legalName, r.nameNormalised, r.status, r.companyType,
      r.incorporationDate, r.registeredAddress, r.facts, r.flags, r.inConservative, r.source, r.sourceUrl,
      r.licenceId, r.snapshotDate, r.datasetTags, r.country, r.sourceCode, r.sourceRecordId, r.recordStatus,
    );
  }
  await client.query(
    `INSERT INTO "NoroRegistryCompany" (
      "id","jurisdiction","companyNumber","legalName","nameNormalised","status","companyType",
      "incorporationDate","registeredAddress","facts","flags","inConservative","source","sourceUrl",
      "licenceId","snapshotDate","datasetTags","country","sourceCode","sourceRecordId","recordStatus","lastSeenAt","updatedAt"
    ) VALUES ${values.join(",")}
    ON CONFLICT ("jurisdiction","companyNumber") DO UPDATE SET
      "legalName"=EXCLUDED."legalName",
      "nameNormalised"=EXCLUDED."nameNormalised",
      "status"=EXCLUDED."status",
      "companyType"=EXCLUDED."companyType",
      "incorporationDate"=EXCLUDED."incorporationDate",
      "registeredAddress"=EXCLUDED."registeredAddress",
      "facts"=EXCLUDED."facts",
      "source"=EXCLUDED."source",
      "sourceUrl"=EXCLUDED."sourceUrl",
      "licenceId"=EXCLUDED."licenceId",
      "snapshotDate"=EXCLUDED."snapshotDate",
      "datasetTags"=EXCLUDED."datasetTags",
      "country"=EXCLUDED."country",
      "sourceCode"=EXCLUDED."sourceCode",
      "sourceRecordId"=EXCLUDED."sourceRecordId",
      "recordStatus"=EXCLUDED."recordStatus",
      "lastSeenAt"=NOW(),
      "updatedAt"=NOW()`,
    params,
  );
  return batch.length;
}

function listFlFiles(root) {
  const out = [];
  for (const name of readdirSync(root).sort()) {
    const p = join(root, name);
    if (statSync(p).isFile() && /cordata\d\.txt$/i.test(name)) out.push(p);
  }
  if (!out.length) throw new Error(`No cordataN.txt under ${root}`);
  return out;
}

async function hashInputs(paths) {
  const hash = createHash("sha256");
  for (const p of paths) {
    hash.update(basename(p));
    hash.update(await sha256File(p));
  }
  return hash.digest("hex");
}

async function main() {
  if (!PROFILES[source]) throw new Error("Provide --source=ny|fl");
  const profile = PROFILES[source];
  const snapshotDate =
    snapshotOverride ||
    (source === "fl" && dir ? "2026-10-07" : new Date().toISOString().slice(0, 10));

  let inputPaths = [];
  if (source === "ny") {
    if (!file) throw new Error("--file=… required for ny");
    inputPaths = [resolve(file)];
  } else {
    if (!dir && !file) throw new Error("--dir=… (extract) or --file=… required for fl");
    inputPaths = dir ? listFlFiles(resolve(dir)) : [resolve(file)];
  }

  const sha256 = await hashInputs(inputPaths);
  let skipUntil = 0;
  if (resume && existsSync(checkpointPath())) {
    try {
      const prev = JSON.parse(readFileSync(checkpointPath(), "utf8"));
      if (prev.sha256 === sha256 && Number.isFinite(prev.processed) && !prev.done) skipUntil = prev.processed;
    } catch { /* ignore */ }
  }

  let client = null;
  if (!dry) {
    const pool = new pg.Pool({ connectionString: dbUrl(), max: 2 });
    client = await pool.connect();
    client._pool = pool;
  }

  let n = 0;
  let skippedFilter = 0;
  let skippedResume = 0;
  let upserted = 0;
  let parseErrors = 0;
  let batchErrors = 0;
  let batch = [];
  const started = Date.now();
  const rssStart = process.memoryUsage().rss;

  const flush = async () => {
    if (!batch.length || dry) { batch = []; return; }
    const attempt = batch;
    batch = [];
    for (let tries = 0; tries < 3; tries++) {
      try {
        upserted += await upsertBatch(client, attempt);
        return;
      } catch (e) {
        batchErrors++;
        if (tries === 2) throw e;
        await new Promise((r) => setTimeout(r, 250 * (tries + 1)));
      }
    }
  };

  const handleRow = async (row) => {
    if (!row) { parseErrors++; return; }
    if (row.skip) { skippedFilter++; return; }
    n++;
    if (n <= skipUntil) { skippedResume++; return; }
    if (dry) {
      if (n - skipUntil <= 3) console.log(JSON.stringify({ sample: { companyNumber: row.companyNumber, legalName: row.legalName, status: row.status } }));
    } else {
      batch.push(row);
      if (batch.length >= batchSize) await flush();
    }
    if (n % checkpointEvery === 0) {
      writeCheckpoint({
        source, inputs: inputPaths, sha256, snapshotDate, retrievedAt, processed: n, upserted,
        skippedFilter, skippedResume, parseErrors, batchErrors, activeOnly, dry, ms: Date.now() - started,
        at: new Date().toISOString(),
      });
      const rate = Math.round((n - skipUntil) / Math.max(0.001, (Date.now() - started) / 1000));
      console.log(JSON.stringify({ ok: true, phase: "progress", processed: n, upserted, rate_rows_per_s: rate }));
    }
  };

  try {
    if (source === "ny") {
      const rl = createInterface({ input: createReadStream(inputPaths[0]), crlfDelay: Infinity });
      let headers = null;
      for await (const line of rl) {
        if (!headers) {
          // CSV header
          headers = [];
          let cur = "", q = false;
          for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (c === '"') q = !q;
            else if (c === "," && !q) { headers.push(cur); cur = ""; }
            else cur += c;
          }
          headers.push(cur);
          continue;
        }
        // parse csv line
        const cols = [];
        let cur = "", q = false;
        for (let i = 0; i < line.length; i++) {
          const c = line[i];
          if (c === '"') {
            if (q && line[i + 1] === '"') { cur += '"'; i++; }
            else q = !q;
          } else if (c === "," && !q) { cols.push(cur); cur = ""; }
          else cur += c;
        }
        cols.push(cur);
        await handleRow(mapNy(headers, cols, snapshotDate, profile));
        if (n >= limit) break;
      }
    } else {
      outer: for (const path of inputPaths) {
        const rl = createInterface({ input: createReadStream(path, { encoding: "latin1" }), crlfDelay: Infinity });
        for await (const line of rl) {
          if (!line) continue;
          await handleRow(mapFl(line, snapshotDate, profile));
          if (n >= limit) break outer;
        }
      }
    }
    await flush();
    const ms = Date.now() - started;
    const meta = {
      ok: true,
      phase: "done",
      source,
      sourceCode: profile.code,
      inputs: inputPaths.map((p) => basename(p)),
      sha256,
      snapshotDate,
      retrievedAt,
      usageRestrictions: profile.usageRestrictions,
      processed: n,
      upserted,
      skippedFilter,
      skippedResume,
      parseErrors,
      batchErrors,
      activeOnly,
      dry,
      done: true,
      ms,
      rows_per_s: Math.round((n - skipUntil) / Math.max(0.001, ms / 1000)),
      rss_mb_delta: Math.round((process.memoryUsage().rss - rssStart) / 1048576),
      at: new Date().toISOString(),
    };
    writeCheckpoint(meta);
    console.log(JSON.stringify(meta, null, 2));
  } finally {
    if (client) { client.release(); await client._pool.end(); }
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
