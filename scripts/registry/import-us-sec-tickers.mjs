#!/usr/bin/env node
/**
 * Import SEC company_tickers.json into NoroRegistryCompany (sourceCode=us_sec).
 * Non-production only. Does not enable NORO_VERIFY_UK_REGISTRY.
 *
 * Usage:
 *   SEC_USER_AGENT='NORO Registry Importer (contact@example.com)' \
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-us-sec-tickers.mjs
 *   node scripts/registry/import-us-sec-tickers.mjs --file=/path/company_tickers.json --dry-run
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const UA = process.env.SEC_USER_AGENT || process.env.NORO_SEC_USER_AGENT || "";
const args = new Map(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? "true"];
}));
const dry = args.has("dry-run");
const file = args.get("file");
const batchSize = Math.max(1, Number(args.get("batch-size") || 200));
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");
const checkpointPath = resolve(checkpointDir, "us-sec-tickers.json");

function dbUrl() {
  if (process.env.REGISTRY_DATABASE_URL) return process.env.REGISTRY_DATABASE_URL;
  if (process.env.REGISTRY_ALLOW_DATABASE_URL === "1" && process.env.DATABASE_URL) return process.env.DATABASE_URL;
  throw new Error("Set REGISTRY_DATABASE_URL (scratch DB). Refusing to use DATABASE_URL unless REGISTRY_ALLOW_DATABASE_URL=1.");
}

function norm(n) {
  return String(n || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\(THE\)|^THE\s+/g, " ")
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function loadJson() {
  if (file) {
    const raw = readFileSync(resolve(file), "utf8");
    return { data: JSON.parse(raw), sha256: createHash("sha256").update(raw).digest("hex"), source: resolve(file) };
  }
  if (!UA.includes("@")) throw new Error("Set SEC_USER_AGENT to an identifying string with contact email (SEC fair-access policy).");
  const url = "https://www.sec.gov/files/company_tickers.json";
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`SEC download failed: ${res.status}`);
  const raw = await res.text();
  return { data: JSON.parse(raw), sha256: createHash("sha256").update(raw).digest("hex"), source: url };
}

function rowsFrom(data, snapshotDate) {
  /** One row per CIK — company_tickers.json lists share-class tickers as separate entries. */
  const byCik = new Map();
  for (const v of Object.values(data)) {
    const cik = String(v.cik_str ?? "").padStart(10, "0");
    const ticker = String(v.ticker ?? "").trim().toUpperCase();
    const title = String(v.title ?? "").trim();
    if (!cik || !title) continue;
    const prev = byCik.get(cik);
    if (!prev) {
      byCik.set(cik, { cik, title, tickers: ticker ? [ticker] : [] });
    } else {
      if (ticker && !prev.tickers.includes(ticker)) prev.tickers.push(ticker);
      // Prefer the longer/more complete conformed title if they differ.
      if (title.length > prev.title.length) prev.title = title;
    }
  }
  const out = [];
  for (const { cik, title, tickers } of byCik.values()) {
    out.push({
      id: `us_sec:${cik}`,
      jurisdiction: "US",
      companyNumber: cik,
      legalName: title,
      nameNormalised: norm(title),
      status: "EDGAR_FILER",
      companyType: "SEC EDGAR filer",
      incorporationDate: null,
      registeredAddress: "{}",
      facts: JSON.stringify({ ticker: tickers[0] || null, tickers, cik }),
      flags: "{}",
      inConservative: true,
      source: "SEC EDGAR (company tickers snapshot)",
      sourceUrl: `https://www.sec.gov/edgar/browse/?CIK=${cik}`,
      licenceId: "us-sec-edgar-public",
      snapshotDate,
      datasetTags: ["sec_company_tickers"],
      country: "US",
      sourceCode: "us_sec",
      sourceRecordId: cik,
      recordStatus: "active",
    });
  }
  return out;
}

async function upsertBatch(client, batch) {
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
      "facts"=EXCLUDED."facts",
      "source"=EXCLUDED."source",
      "sourceUrl"=EXCLUDED."sourceUrl",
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
}

async function main() {
  const started = Date.now();
  const rssStart = process.memoryUsage().rss;
  const { data, sha256, source } = await loadJson();
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const rows = rowsFrom(data, snapshotDate);
  mkdirSync(checkpointDir, { recursive: true });
  const meta = { source, sha256, snapshotDate, count: rows.length, dry, at: new Date().toISOString() };
  writeFileSync(checkpointPath, JSON.stringify(meta, null, 2));
  console.log(JSON.stringify({ ok: true, phase: "parsed", ...meta, parse_ms: Date.now() - started }, null, 2));
  if (dry) return;

  const pool = new pg.Pool({ connectionString: dbUrl(), max: 2 });
  const client = await pool.connect();
  let upserted = 0;
  let batchErrors = 0;
  try {
    for (let i = 0; i < rows.length; i += batchSize) {
      const chunk = rows.slice(i, i + batchSize);
      for (let tries = 0; tries < 3; tries++) {
        try {
          await upsertBatch(client, chunk);
          upserted += chunk.length;
          break;
        } catch (e) {
          batchErrors++;
          if (tries === 2) throw e;
          await new Promise((r) => setTimeout(r, 250 * (tries + 1)));
        }
      }
      if (upserted % 2000 === 0 || upserted === rows.length) {
        writeFileSync(checkpointPath, JSON.stringify({ ...meta, upserted, batchErrors, ms: Date.now() - started }, null, 2));
        console.log(JSON.stringify({ ok: true, phase: "progress", upserted }));
      }
    }
    const ms = Date.now() - started;
    const done = {
      ...meta, upserted, batchErrors, done: true, ms,
      rows_per_s: Math.round(upserted / Math.max(0.001, ms / 1000)),
      rss_mb_delta: Math.round((process.memoryUsage().rss - rssStart) / 1048576),
    };
    writeFileSync(checkpointPath, JSON.stringify(done, null, 2));
    console.log(JSON.stringify({ ok: true, phase: "upserted", ...done }, null, 2));
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
