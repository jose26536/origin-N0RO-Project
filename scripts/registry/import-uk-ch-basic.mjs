#!/usr/bin/env node
/**
 * Reproducible UK Companies House Basic Company Data → NoroRegistryCompany importer.
 * Reads official CH CSV columns (replaces missing verify_v1 generator).
 * Non-production only. Does not enable NORO_VERIFY_UK_REGISTRY.
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-uk-ch-basic.mjs --zip=/path/BasicCompanyDataAsOneFile-2026-10-01.zip
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-uk-ch-basic.mjs --csv=/path/file.csv --limit=100000
 *   Flags: --dry-run --limit=N --checkpoint-every=50000 --snapshot-date=YYYY-MM-DD --resume --batch-size=100
 */
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename } from "node:path";
import { spawn } from "node:child_process";
import pg from "pg";

const args = new Map(process.argv.slice(2).map((a) => {
  const m = a.replace(/^--/, "").split("=");
  return [m[0], m[1] ?? "true"];
}));
const dry = args.has("dry-run");
const resume = args.has("resume");
const limit = args.has("limit") ? Number(args.get("limit")) : Infinity;
const zipPath = args.get("zip");
const csvPath = args.get("csv");
const snapshotOverride = args.get("snapshot-date");
const checkpointEvery = Number(args.get("checkpoint-every") || 50_000);
const batchSize = Math.max(1, Number(args.get("batch-size") || 100));
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");
const checkpointPath = resolve(checkpointDir, "uk-ch-basic.json");

function dbUrl() {
  if (process.env.REGISTRY_DATABASE_URL) return process.env.REGISTRY_DATABASE_URL;
  if (process.env.REGISTRY_ALLOW_DATABASE_URL === "1" && process.env.DATABASE_URL) return process.env.DATABASE_URL;
  throw new Error("Set REGISTRY_DATABASE_URL (scratch DB). Refusing DATABASE_URL unless REGISTRY_ALLOW_DATABASE_URL=1.");
}

function norm(n) {
  return String(n || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\(THE\)|^THE\s+/g, " ")
    .replace(/\b(LIMITED|LTD|PLC|LLP|CIC|CYF|PUBLIC LIMITED COMPANY|LIMITED LIABILITY PARTNERSHIP|LP|UNLIMITED)\b\.?/g, " ")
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
      if (q && line[i + 1] === '"') { cur += '"'; i++; }
      else q = !q;
    } else if (c === "," && !q) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

function snapshotFromName(name) {
  const m = String(name).match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : new Date().toISOString().slice(0, 10);
}

async function unzipFirstCsv(zip) {
  const outDir = resolve(checkpointDir, "uk-extract");
  mkdirSync(outDir, { recursive: true });
  await new Promise((res, rej) => {
    const p = spawn("unzip", ["-o", "-j", zip, "*.csv", "-d", outDir], { stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? res() : rej(new Error(`unzip exit ${code}`))));
  });
  const csvs = readdirSync(outDir).filter((f) => f.toLowerCase().endsWith(".csv"));
  if (!csvs.length) throw new Error("No CSV in zip");
  return resolve(outDir, csvs.sort()[0]);
}

function mapRow(headers, cols, snapshotDate) {
  // Official CH CSVs pad some header names with a leading space after the comma.
  const get = (k) => {
    const i = headers.findIndex((h) => String(h).trim() === k);
    return i >= 0 ? (cols[i] ?? "").trim() : "";
  };
  const number = get("CompanyNumber").toUpperCase();
  const name = get("CompanyName");
  if (!number || !name) return null;
  const addr = {
    line1: get("RegAddress.AddressLine1") || get("RegAddress.CareOf"),
    line2: get("RegAddress.AddressLine2"),
    postTown: get("RegAddress.PostTown"),
    county: get("RegAddress.County"),
    postcode: get("RegAddress.PostCode"),
    country: get("RegAddress.Country") || get("CountryOfOrigin"),
  };
  const prev = [];
  for (let n = 1; n <= 10; n++) {
    const pn = get(`PreviousName_${n}.CompanyName`);
    if (pn) prev.push({ name: pn, changeDate: get(`PreviousName_${n}.CONDATE`) || null });
  }
  return {
    id: `uk_ch:${number}`,
    jurisdiction: "GB",
    companyNumber: number,
    legalName: name,
    nameNormalised: norm(name),
    status: get("CompanyStatus") || "Unknown",
    companyType: get("CompanyCategory") || "Unknown",
    incorporationDate: get("IncorporationDate") || null,
    registeredAddress: JSON.stringify(addr),
    facts: JSON.stringify({ previousNames: prev, uri: get("URI") || null }),
    flags: "{}",
    inConservative: true,
    source: "Companies House (bulk snapshot)",
    sourceUrl: get("URI") || `https://find-and-update.company-information.service.gov.uk/company/${number}`,
    licenceId: "uk-ch-public-register",
    snapshotDate,
    datasetTags: ["ch_basic_company_data"],
    country: "GB",
    sourceCode: "uk_ch",
    sourceRecordId: number,
    recordStatus: "active",
    previousNames: prev,
  };
}

function writeCheckpoint(meta) {
  mkdirSync(checkpointDir, { recursive: true });
  writeFileSync(checkpointPath, JSON.stringify(meta, null, 2));
}

async function upsertBatch(client, batch) {
  if (!batch.length) return { companies: 0, previousNames: 0 };
  const cols = 21;
  const values = [];
  const params = [];
  let p = 1;
  for (const r of batch) {
    const placeholders = [];
    for (let i = 0; i < cols; i++) placeholders.push(`$${p++}`);
    values.push(`(${placeholders.join(",")},NOW(),NOW())`);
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

  const prevRows = [];
  for (const r of batch) {
    for (const [seq, pn] of (r.previousNames || []).entries()) {
      prevRows.push({
        id: `uk_ch_prev:${r.companyNumber}:${seq}`,
        companyId: r.id,
        seq,
        changeDate: pn.changeDate,
        name: pn.name,
        nameNormalised: norm(pn.name),
      });
    }
  }
  if (prevRows.length) {
    const pv = [];
    const pp = [];
    let q = 1;
    for (const pn of prevRows) {
      pv.push(`($${q++},$${q++},$${q++},$${q++},$${q++},$${q++})`);
      pp.push(pn.id, pn.companyId, pn.seq, pn.changeDate, pn.name, pn.nameNormalised);
    }
    await client.query(
      `INSERT INTO "NoroRegistryPreviousName" ("id","companyId","seq","changeDate","name","nameNormalised")
       VALUES ${pv.join(",")}
       ON CONFLICT ("id") DO UPDATE SET
         "name"=EXCLUDED."name",
         "nameNormalised"=EXCLUDED."nameNormalised",
         "changeDate"=EXCLUDED."changeDate"`,
      pp,
    );
  }
  return { companies: batch.length, previousNames: prevRows.length };
}

async function main() {
  if (!zipPath && !csvPath) throw new Error("Provide --zip=… or --csv=…");
  mkdirSync(checkpointDir, { recursive: true });
  let csv = csvPath ? resolve(csvPath) : null;
  const sourceLabel = zipPath || csvPath;
  const snapshotDate = snapshotOverride || snapshotFromName(basename(sourceLabel));
  if (zipPath) csv = await unzipFirstCsv(resolve(zipPath));

  const hash = createHash("sha256");
  const rs = createReadStream(csv);
  rs.on("data", (c) => hash.update(c));
  await new Promise((res, rej) => { rs.on("end", res); rs.on("error", rej); });
  const sha256 = hash.digest("hex");

  let skipUntil = 0;
  if (resume && existsSync(checkpointPath)) {
    try {
      const prev = JSON.parse(readFileSync(checkpointPath, "utf8"));
      if (prev.sha256 === sha256 && Number.isFinite(prev.processed) && !prev.done) {
        skipUntil = prev.processed;
        console.log(JSON.stringify({ ok: true, phase: "resume", skipUntil, sha256 }));
      }
    } catch {
      /* ignore corrupt checkpoint */
    }
  }

  let client = null;
  if (!dry) {
    const pool = new pg.Pool({ connectionString: dbUrl(), max: 2 });
    client = await pool.connect();
    client._pool = pool;
  }

  const rl = createInterface({ input: createReadStream(csv), crlfDelay: Infinity });
  let headers = null;
  let n = 0;
  let skipped = 0;
  let upserted = 0;
  let prevNames = 0;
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
        const r = await upsertBatch(client, attempt);
        upserted += r.companies;
        prevNames += r.previousNames;
        return;
      } catch (e) {
        batchErrors++;
        if (tries === 2) throw e;
        await new Promise((r) => setTimeout(r, 250 * (tries + 1)));
      }
    }
  };

  try {
    for await (const line of rl) {
      if (!headers) { headers = parseCsvLine(line).map((h) => h.trim()); continue; }
      let row;
      try {
        row = mapRow(headers, parseCsvLine(line), snapshotDate);
      } catch {
        parseErrors++;
        continue;
      }
      if (!row) { parseErrors++; continue; }
      n++;
      if (n <= skipUntil) { skipped++; continue; }
      if (dry) {
        if (n - skipUntil <= 3) console.log(JSON.stringify({ sample: { companyNumber: row.companyNumber, legalName: row.legalName } }));
      } else {
        batch.push(row);
        if (batch.length >= batchSize) await flush();
      }
      if (n % checkpointEvery === 0) {
        writeCheckpoint({
          source: sourceLabel, sha256, snapshotDate, processed: n, skipped, upserted, prevNames,
          parseErrors, batchErrors, dry, resume, ms: Date.now() - started, at: new Date().toISOString(),
        });
        const rate = Math.round((n - skipUntil) / Math.max(0.001, (Date.now() - started) / 1000));
        console.log(JSON.stringify({ ok: true, phase: "progress", processed: n, upserted, rate_rows_per_s: rate }));
      }
      if (n >= limit) break;
    }
    await flush();
    const ms = Date.now() - started;
    const meta = {
      source: sourceLabel, sha256, snapshotDate, processed: n, skipped, upserted, prevNames,
      parseErrors, batchErrors, dry, done: true, ms, rows_per_s: Math.round((n - skipUntil) / Math.max(0.001, ms / 1000)),
      rss_mb_delta: Math.round((process.memoryUsage().rss - rssStart) / 1048576),
      at: new Date().toISOString(),
    };
    writeCheckpoint(meta);
    console.log(JSON.stringify({ ok: true, phase: "done", ...meta }, null, 2));
  } finally {
    if (client) { client.release(); await client._pool.end(); }
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
