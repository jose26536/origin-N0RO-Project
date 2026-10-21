#!/usr/bin/env node
/**
 * Import US state business registries into NoroRegistryCompany (scratch DB only).
 * Supported: ny (Open NY Active Corporations), fl (Sunbiz quarterly cordata).
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-state.mjs --source=ny --file=/path.csv
 *   REGISTRY_DATABASE_URL=… node tools/noro-registry/import-us-state.mjs --source=fl --dir=/path/extract --active-only --resume
 *
 * Does not touch production. Does not enable purchases or NORO_VERIFY_UK_REGISTRY.
 */
import { createHash } from "node:crypto";
import {
  createReadStream,
  readdirSync,
  statSync,
  existsSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename, join, dirname } from "node:path";
import pg from "pg";
import { STATE_PROFILES } from "./lib/profiles.mjs";
import { assertDiskSpace, defaultMinFreeBytes } from "./lib/disk-space.mjs";
import { writeCheckpoint, resumeProcessed } from "./lib/checkpoint.mjs";
import { upsertRegistryBatch, registryDatabaseUrl } from "./lib/upsert.mjs";
import { mapNyRow, parseCsvLine } from "./lib/map-ny.mjs";
import { mapFlLine } from "./lib/map-fl.mjs";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const m = a.replace(/^--/, "").split("=");
    return [m[0], m[1] ?? "true"];
  }),
);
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
const skipDiskCheck = args.has("skip-disk-check");
const minFree = args.has("min-free-bytes")
  ? Number(args.get("min-free-bytes"))
  : defaultMinFreeBytes(source);

function sha256File(path) {
  const hash = createHash("sha256");
  const rs = createReadStream(path);
  return new Promise((res, rej) => {
    rs.on("data", (c) => hash.update(c));
    rs.on("end", () => res(hash.digest("hex")));
    rs.on("error", rej);
  });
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
  if (!STATE_PROFILES[source]) throw new Error("Provide --source=ny|fl");
  const profile = STATE_PROFILES[source];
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
  for (const p of inputPaths) {
    if (!existsSync(p)) throw new Error(`Missing input: ${p}`);
  }

  if (!skipDiskCheck && !dry) {
    const probe = dirname(inputPaths[0]);
    const disk = assertDiskSpace(probe, minFree);
    console.log(
      JSON.stringify({
        ok: true,
        phase: "disk_check",
        free_gb: Number((disk.freeBytes / 1e9).toFixed(2)),
        min_free_gb: Number((minFree / 1e9).toFixed(2)),
      }),
    );
  }

  const sha256 = await hashInputs(inputPaths);
  const ckName = `us-state-${source}.json`;
  let skipUntil = resume ? resumeProcessed(ckName, sha256) : 0;

  let client = null;
  if (!dry) {
    const pool = new pg.Pool({ connectionString: registryDatabaseUrl(), max: 2 });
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
  const errorSamples = [];

  const flush = async () => {
    if (!batch.length || dry) {
      batch = [];
      return;
    }
    const attempt = batch;
    batch = [];
    for (let tries = 0; tries < 3; tries++) {
      try {
        upserted += await upsertRegistryBatch(client, attempt);
        return;
      } catch (e) {
        batchErrors++;
        if (errorSamples.length < 5) {
          errorSamples.push(String(e.message || e).slice(0, 200));
        }
        if (tries === 2) throw e;
        await new Promise((r) => setTimeout(r, 250 * (tries + 1)));
      }
    }
  };

  const handleRow = async (row) => {
    if (!row) {
      parseErrors++;
      return;
    }
    if (row.skip) {
      skippedFilter++;
      return;
    }
    n++;
    if (n <= skipUntil) {
      skippedResume++;
      return;
    }
    if (dry) {
      if (n - skipUntil <= 3) {
        console.log(
          JSON.stringify({
            sample: {
              companyNumber: row.companyNumber,
              legalName: row.legalName,
              status: row.status,
            },
          }),
        );
      }
    } else {
      batch.push(row);
      if (batch.length >= batchSize) await flush();
    }
    if (n % checkpointEvery === 0) {
      writeCheckpoint(ckName, {
        source,
        inputs: inputPaths,
        sha256,
        snapshotDate,
        retrievedAt,
        processed: n,
        upserted,
        skippedFilter,
        skippedResume,
        parseErrors,
        batchErrors,
        activeOnly,
        dry,
        ms: Date.now() - started,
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
          headers = parseCsvLine(line);
          continue;
        }
        await handleRow(mapNyRow(headers, parseCsvLine(line), snapshotDate, profile, retrievedAt));
        if (n >= limit) break;
      }
    } else {
      outer: for (const path of inputPaths) {
        const rl = createInterface({
          input: createReadStream(path, { encoding: "latin1" }),
          crlfDelay: Infinity,
        });
        for await (const line of rl) {
          if (!line) continue;
          await handleRow(mapFlLine(line, snapshotDate, profile, retrievedAt, activeOnly));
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
      licenceId: profile.licenceId,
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
      errorSamples,
      activeOnly,
      dry,
      done: true,
      ms,
      rows_per_s: Math.round((n - skipUntil) / Math.max(0.001, ms / 1000)),
      rss_mb_delta: Math.round((process.memoryUsage().rss - rssStart) / 1048576),
      at: new Date().toISOString(),
      note:
        source === "fl"
          ? "processed = rows after active-only filter when --active-only; skippedFilter = inactive/other. Do not report ZIP size as company count."
          : undefined,
    };
    writeCheckpoint(ckName, meta);
    console.log(JSON.stringify(meta, null, 2));
  } finally {
    if (client) {
      client.release();
      await client._pool.end();
    }
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
