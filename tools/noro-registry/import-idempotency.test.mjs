/**
 * Automated tests: parsers, disk gate, and repeated imports do not duplicate rows.
 * Run: node --test tools/noro-registry/import-idempotency.test.mjs
 * Integration cases require REGISTRY_DATABASE_URL pointing at scratch Postgres.
 */
import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { mapNyRow, parseCsvLine } from "./lib/map-ny.mjs";
import { mapFlLine } from "./lib/map-fl.mjs";
import { rowsFromSecTickers } from "./lib/map-sec.mjs";
import { checkDiskSpace, assertDiskSpace } from "./lib/disk-space.mjs";
import { STATE_PROFILES } from "./lib/profiles.mjs";
import { upsertRegistryBatch } from "./lib/upsert.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const nyFixture = join(root, "fixtures/ny-active-sample.csv");
const flFixture = join(root, "fixtures/fl-sample/cordata1.txt");
const secFixture = join(root, "fixtures/sec-tickers-sample.json");

describe("registry import mappers", () => {
  it("maps NY CSV rows with stable ids", () => {
    const lines = readFileSync(nyFixture, "utf8").trim().split("\n");
    const headers = parseCsvLine(lines[0]);
    const row = mapNyRow(headers, parseCsvLine(lines[1]), "2026-10-01", STATE_PROFILES.ny, "2026-10-21");
    assert.ok(row);
    assert.match(row.id, /^us_ny:/);
    assert.equal(row.jurisdiction, "NY");
    assert.equal(row.licenceId, "us-ny-open-ny");
    assert.equal(row.sourceCode, "us_ny");
    assert.ok(row.companyNumber);
    assert.ok(row.nameNormalised);
  });

  it("maps FL fixed-width and filters inactive when active-only", () => {
    const lines = readFileSync(flFixture, "latin1").trim().split("\n");
    assert.equal(lines.length, 3);
    const a = mapFlLine(lines[0], "2026-10-07", STATE_PROFILES.fl, "2026-10-21", true);
    const inactive = mapFlLine(lines[1], "2026-10-07", STATE_PROFILES.fl, "2026-10-21", true);
    const a2 = mapFlLine(lines[2], "2026-10-07", STATE_PROFILES.fl, "2026-10-21", true);
    assert.equal(a.companyNumber, "P25000000001");
    assert.equal(inactive.skip, true);
    assert.equal(a2.recordStatus, "active");
    const allStatuses = mapFlLine(lines[1], "2026-10-07", STATE_PROFILES.fl, "2026-10-21", false);
    assert.equal(allStatuses.status, "Inactive");
  });

  it("rejects short/malformed FL lines", () => {
    assert.equal(mapFlLine("too-short", "2026-10-07", STATE_PROFILES.fl, "2026-10-21", true), null);
  });

  it("dedupes SEC tickers to one row per CIK", () => {
    const data = JSON.parse(readFileSync(secFixture, "utf8"));
    const rows = rowsFromSecTickers(data, "2026-10-21");
    assert.equal(rows.length, 2);
    const apple = rows.find((r) => r.companyNumber === "0000320193");
    assert.ok(apple);
    const facts = JSON.parse(apple.facts);
    assert.ok(facts.tickers.includes("AAPL"));
    assert.ok(facts.tickers.includes("AAPL.W"));
  });
});

describe("disk space gate", () => {
  it("reports free space and fails when requirement is absurd", () => {
    const ok = checkDiskSpace("/tmp", 1024);
    assert.equal(ok.ok, true);
    assert.ok(ok.freeBytes > 0);
    assert.throws(() => assertDiskSpace("/tmp", Number.MAX_SAFE_INTEGER), /Insufficient disk space/);
  });
});

const hasDb = Boolean(process.env.REGISTRY_DATABASE_URL);

describe("idempotent upsert against scratch DB", { skip: !hasDb }, () => {
  /** @type {import('pg').Client} */
  let client;
  const ids = [];

  before(async () => {
    client = new pg.Client({ connectionString: process.env.REGISTRY_DATABASE_URL });
    await client.connect();
  });

  after(async () => {
    if (ids.length) {
      await client.query(`DELETE FROM "NoroRegistryCompany" WHERE id = ANY($1::text[])`, [ids]);
    }
    await client.end();
  });

  it("repeated upserts do not inflate row counts", async () => {
    const lines = readFileSync(nyFixture, "utf8").trim().split("\n");
    const headers = parseCsvLine(lines[0]);
    const batch = [];
    for (let i = 1; i < lines.length; i++) {
      const row = mapNyRow(headers, parseCsvLine(lines[i]), "2026-10-01", STATE_PROFILES.ny, "2026-10-21");
      if (!row) continue;
      // Isolate from real NY corpus with test-only company numbers
      row.companyNumber = `TEST-IDEM-${row.companyNumber}`;
      row.id = `us_ny:${row.companyNumber}`;
      row.sourceRecordId = row.companyNumber;
      batch.push(row);
      ids.push(row.id);
    }
    assert.ok(batch.length >= 5);

    const countFor = async () => {
      const r = await client.query(
        `SELECT COUNT(*)::int AS c FROM "NoroRegistryCompany" WHERE id = ANY($1::text[])`,
        [ids],
      );
      return r.rows[0].c;
    };

    await upsertRegistryBatch(client, batch);
    const afterFirst = await countFor();
    assert.equal(afterFirst, batch.length);

    // Mutate a field and re-upsert — count must stay stable
    batch[0].legalName = `${batch[0].legalName} UPDATED`;
    batch[0].nameNormalised = `${batch[0].nameNormalised} UPDATED`;
    await upsertRegistryBatch(client, batch);
    await upsertRegistryBatch(client, batch);
    const afterRepeat = await countFor();
    assert.equal(afterRepeat, batch.length);

    const name = await client.query(`SELECT "legalName" FROM "NoroRegistryCompany" WHERE id = $1`, [
      batch[0].id,
    ]);
    assert.match(name.rows[0].legalName, /UPDATED$/);
  });

  it("CLI import with --resume does not duplicate (NY fixture)", async () => {
    const ckDir = mkdtempSync(join(tmpdir(), "noro-ck-"));
    const env = {
      ...process.env,
      REGISTRY_CHECKPOINT_DIR: ckDir,
      REGISTRY_DATABASE_URL: process.env.REGISTRY_DATABASE_URL,
    };
    const script = join(root, "import-us-state.mjs");
    const run = (extra) =>
      spawnSync(
        process.execPath,
        [
          script,
          "--source=ny",
          `--file=${nyFixture}`,
          "--snapshot-date=2026-10-01",
          "--retrieved-at=2026-10-21",
          "--skip-disk-check",
          "--batch-size=10",
          "--checkpoint-every=5",
          ...extra,
        ],
        { env, encoding: "utf8" },
      );

    // Use limit so we don't collide with full NY corpus company numbers from sample —
    // fixture uses real DOS IDs; count by snapshot provenance instead.
    const before = await client.query(
      `SELECT COUNT(*)::int AS c FROM "NoroRegistryCompany"
       WHERE "sourceCode"='us_ny' AND "snapshotDate"='2026-10-01'
         AND "companyNumber" IN (
           SELECT trim(both '"' from split_part(line, ',', 1))
           FROM unnest(string_to_array($1, E'\\n')) AS line
           WHERE line <> '' AND line NOT LIKE 'DOS ID%'
         )`,
      [readFileSync(nyFixture, "utf8")],
    );
    // Simpler: collect expected ids from mapper
    const lines = readFileSync(nyFixture, "utf8").trim().split("\n");
    const headers = parseCsvLine(lines[0]);
    const expectedIds = [];
    for (let i = 1; i < lines.length; i++) {
      const row = mapNyRow(headers, parseCsvLine(lines[i]), "2026-10-01", STATE_PROFILES.ny, "2026-10-21");
      if (row) expectedIds.push(row.id);
    }

    const first = run([]);
    assert.equal(first.status, 0, first.stderr || first.stdout);
    const mid = await client.query(
      `SELECT COUNT(*)::int AS c FROM "NoroRegistryCompany" WHERE id = ANY($1::text[])`,
      [expectedIds],
    );
    assert.equal(mid.rows[0].c, expectedIds.length);

    const second = run(["--resume"]);
    assert.equal(second.status, 0, second.stderr || second.stdout);
    const end = await client.query(
      `SELECT COUNT(*)::int AS c FROM "NoroRegistryCompany" WHERE id = ANY($1::text[])`,
      [expectedIds],
    );
    assert.equal(end.rows[0].c, expectedIds.length);

    // cleanup fixture rows that may overlap production scratch NY data — leave real corpus;
    // only delete if legalName matches sample and we want clean slate: skip delete of real IDs
    void before;
    rmSync(ckDir, { recursive: true, force: true });
  });
});
