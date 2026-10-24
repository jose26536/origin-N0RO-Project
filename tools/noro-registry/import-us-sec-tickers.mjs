#!/usr/bin/env node
/**
 * Import SEC company_tickers.json into NoroRegistryCompany (sourceCode=us_sec).
 * Scratch DB only.
 *
 *   SEC_USER_AGENT='NORO Registry Importer (contact@example.com)' \
 *   REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-sec-tickers.mjs
 *   node tools/noro-registry/import-us-sec-tickers.mjs --file=./fixtures/sec-tickers-sample.json
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { SEC_PROFILE } from "./lib/profiles.mjs";
import { assertDiskSpace, defaultMinFreeBytes } from "./lib/disk-space.mjs";
import { writeCheckpoint } from "./lib/checkpoint.mjs";
import { upsertRegistryBatch, registryDatabaseUrl } from "./lib/upsert.mjs";
import { rowsFromSecTickers } from "./lib/map-sec.mjs";

const UA = process.env.SEC_USER_AGENT || process.env.NORO_SEC_USER_AGENT || "";
const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const dry = args.has("dry-run");
const file = args.get("file");
const batchSize = Math.max(1, Number(args.get("batch-size") || 200));
const skipDiskCheck = args.has("skip-disk-check");
const snapshotDate = args.get("snapshot-date") || new Date().toISOString().slice(0, 10);

async function loadJson() {
  if (file) {
    const raw = readFileSync(resolve(file), "utf8");
    return {
      data: JSON.parse(raw),
      sha256: createHash("sha256").update(raw).digest("hex"),
      source: resolve(file),
    };
  }
  if (!UA.includes("@")) {
    throw new Error("Set SEC_USER_AGENT to an identifying string with contact email (SEC fair-access).");
  }
  const url = SEC_PROFILE.downloadUrl;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`SEC download failed: ${res.status}`);
  const raw = await res.text();
  return {
    data: JSON.parse(raw),
    sha256: createHash("sha256").update(raw).digest("hex"),
    source: url,
  };
}

async function main() {
  if (!skipDiskCheck && !dry) {
    assertDiskSpace("/tmp", defaultMinFreeBytes("sec"));
  }
  const { data, sha256, source } = await loadJson();
  const rows = rowsFromSecTickers(data, snapshotDate);
  console.log(
    JSON.stringify({
      ok: true,
      phase: "parsed",
      source,
      sha256,
      snapshotDate,
      count: rows.length,
      dry,
      at: new Date().toISOString(),
    }),
  );

  if (dry) {
    console.log(JSON.stringify({ sample: rows.slice(0, 3) }, null, 2));
    return;
  }

  const pool = new pg.Pool({ connectionString: registryDatabaseUrl(), max: 2 });
  const client = await pool.connect();
  let upserted = 0;
  let batchErrors = 0;
  const started = Date.now();
  const rssStart = process.memoryUsage().rss;
  try {
    for (let i = 0; i < rows.length; i += batchSize) {
      const slice = rows.slice(i, i + batchSize);
      for (let tries = 0; tries < 3; tries++) {
        try {
          upserted += await upsertRegistryBatch(client, slice);
          break;
        } catch (e) {
          batchErrors++;
          if (tries === 2) throw e;
          await new Promise((r) => setTimeout(r, 250 * (tries + 1)));
        }
      }
      if ((i + batchSize) % 2000 < batchSize) {
        console.log(JSON.stringify({ ok: true, phase: "progress", upserted }));
      }
    }
    const ms = Date.now() - started;
    const meta = {
      ok: true,
      phase: "upserted",
      source,
      sha256,
      snapshotDate,
      count: rows.length,
      upserted,
      batchErrors,
      done: true,
      ms,
      rows_per_s: Math.round(rows.length / Math.max(0.001, ms / 1000)),
      rss_mb_delta: Math.round((process.memoryUsage().rss - rssStart) / 1048576),
      at: new Date().toISOString(),
    };
    writeCheckpoint("us-sec-tickers.json", meta);
    console.log(JSON.stringify(meta, null, 2));
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
