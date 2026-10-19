#!/usr/bin/env node
/**
 * Import CMS NPPES Type-2 (organization) NPIs into NoroRegistryCompany.
 * FOIA / public dissemination file — APPROVED for reuse of federal public data.
 * Scratch DB only. Prefer weekly zip for samples; monthly full file is ~1GB+.
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-cms-nppes.mjs --zip=/tmp/.../Weekly_V2.zip --limit=20000
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-cms-nppes.mjs --csv=/path/npidata.csv --dry-run --limit=20
 *
 * Filters Entity Type Code = 2 (organizations). companyNumber = NPI; jurisdiction = practice state.
 */
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename } from "node:path";
import { spawn } from "node:child_process";
import pg from "pg";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const m = a.replace(/^--/, "").split("=");
    return [m[0], m[1] ?? "true"];
  }),
);

const dry = args.has("dry-run");
const limit = args.has("limit") ? Number(args.get("limit")) : Infinity;
const zipPath = args.get("zip");
const csvPath = args.get("csv");
const batchSize = Math.max(1, Number(args.get("batch-size") || 100));
const snapshotDate = args.get("snapshot-date") || new Date().toISOString().slice(0, 10);
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");

const SOURCE = {
  code: "us_cms_nppes",
  licenceId: "us-cms-nppes-foia-public",
  licenceClass: "APPROVED",
  label: "CMS NPPES NPI Registry (organization / Type 2)",
  sourceUrl: "https://download.cms.gov/nppes/NPI_Files.html",
  tags: ["cms_nppes", "npi", "federal_public"],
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
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED|LLP|LP|PC|PA|PLLC)\b\.?/g, " ")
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
  return out.map((s) => s.replace(/^"|"$/g, ""));
}

async function unzipCsv(zip) {
  const outDir = resolve(checkpointDir, "nppes-extract");
  mkdirSync(outDir, { recursive: true });
  await new Promise((res, rej) => {
    const p = spawn("unzip", ["-o", "-j", zip, "-d", outDir], { stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? res() : rej(new Error(`unzip exit ${code}`))));
  });
  const files = readdirSync(outDir).filter(
    (f) => /npidata/i.test(f) && f.toLowerCase().endsWith(".csv") && !/fileheader/i.test(f),
  );
  if (!files.length) {
    const any = readdirSync(outDir).filter((f) => f.toLowerCase().endsWith(".csv") && !/fileheader/i.test(f));
    if (!any.length) throw new Error("No CSV in NPPES zip");
    return resolve(outDir, any.sort((a, b) => b.length - a.length)[0]);
  }
  // Prefer the largest npidata file (actual data, not tiny stubs)
  const ranked = files
    .map((f) => ({ f, size: statSync(resolve(outDir, f)).size }))
    .sort((a, b) => b.size - a.size);
  return resolve(outDir, ranked[0].f);
}

function mapRow(headers, cols) {
  const idx = Object.fromEntries(headers.map((h, i) => [h.trim().replace(/^"|"$/g, ""), i]));
  const get = (k) => {
    const i = idx[k];
    return i == null ? "" : String(cols[i] ?? "").trim();
  };
  const entityType = get("Entity Type Code");
  if (entityType !== "2") return null; // organizations only
  const npi = get("NPI").replace(/\D/g, "");
  const name = get("Provider Organization Name (Legal Business Name)");
  if (!npi || npi.length !== 10 || !name) return null;
  const state = (get("Provider Business Practice Location Address State Name") || get("Provider Business Mailing Address State Name") || "US").toUpperCase();
  const phone = get("Provider Business Practice Location Address Telephone Number") || get("Provider Business Mailing Address Telephone Number") || null;
  const status = get("NPI Deactivation Date") ? "Deactivated" : "Active";
  return {
    jurisdiction: state.length === 2 ? state : "US",
    companyNumber: npi,
    legalName: name,
    nameNormalised: norm(name),
    status,
    companyType: "HealthcareOrganization",
    incorporationDate: get("Provider Enumeration Date") ? get("Provider Enumeration Date").slice(0, 10) : null,
    registeredAddress: {
      line1: get("Provider Business Practice Location Address Address Line 1") || get("Provider Business Mailing Address Address Line 1"),
      line2: get("Provider Business Practice Location Address Address Line 2") || "",
      postTown: get("Provider Business Practice Location Address City Name") || get("Provider Business Mailing Address City Name"),
      region: state,
      postcode: get("Provider Business Practice Location Address Postal Code") || get("Provider Business Mailing Address Postal Code"),
      country: get("Provider Business Practice Location Address Country Code (If outside U.S.)") || "US",
    },
    facts: {
      npi,
      enumerationDate: get("Provider Enumeration Date") || null,
      lastUpdate: get("Last Update Date") || null,
      taxonomy: get("Healthcare Provider Taxonomy Code_1") || null,
      ein: get("Employer Identification Number (EIN)") || null,
      usageRestrictions: `${SOURCE.licenceClass}: ${SOURCE.licenceId}`,
      retrievedAt: snapshotDate,
      datasetDate: snapshotDate,
    },
    phone: phone && phone.replace(/\D/g, "").length >= 10 ? phone : null,
  };
}

function rowId(jurisdiction, companyNumber) {
  return createHash("sha256").update(`${SOURCE.code}:${jurisdiction}:${companyNumber}`).digest("hex").slice(0, 32);
}

async function upsertBatch(client, mapped) {
  let inserted = 0;
  let updated = 0;
  let contacts = 0;
  for (const m of mapped) {
    const id = rowId(m.jurisdiction, m.companyNumber);
    const res = await client.query(
      `INSERT INTO "NoroRegistryCompany" (
        id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
        "incorporationDate", "registeredAddress", facts, flags, "inConservative", source, "sourceUrl",
        "licenceId", "snapshotDate", "datasetTags", country, "sourceCode", "sourceRecordId",
        "lastSeenAt", "recordStatus", "updatedAt"
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,'{}'::jsonb,true,$11,$12,$13,$14,$15::text[],'US',$16,$17,NOW(),'active',NOW()
      )
      ON CONFLICT (jurisdiction, "companyNumber") DO UPDATE SET
        "legalName" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."legalName" ELSE "NoroRegistryCompany"."legalName" END,
        "nameNormalised" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."nameNormalised" ELSE "NoroRegistryCompany"."nameNormalised" END,
        status = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED.status ELSE "NoroRegistryCompany".status END,
        "registeredAddress" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."registeredAddress" ELSE "NoroRegistryCompany"."registeredAddress" END,
        facts = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED.facts ELSE "NoroRegistryCompany".facts END,
        "lastSeenAt" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN NOW() ELSE "NoroRegistryCompany"."lastSeenAt" END,
        "updatedAt" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN NOW() ELSE "NoroRegistryCompany"."updatedAt" END
      RETURNING (xmax = 0) AS was_insert, "sourceCode", id`,
      [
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
        SOURCE.label,
        SOURCE.sourceUrl,
        SOURCE.licenceId,
        snapshotDate,
        SOURCE.tags,
        SOURCE.code,
        m.companyNumber,
      ],
    );
    const row = res.rows[0];
    if (row?.was_insert) inserted++;
    else if (row?.sourceCode === SOURCE.code) updated++;
    if (m.phone && row?.id && row?.sourceCode === SOURCE.code) {
      const cid = createHash("sha256").update(`${row.id}:business_phone:${m.phone}`).digest("hex").slice(0, 32);
      await client.query(
        `INSERT INTO "NoroRegistryContact" (
          id, "companyId", "contactType", value, status, "verifiedAt", "sourceCode", "sourceUrl",
          "sourceRecordId", "licenceId", "retrievedAt", "createdAt", "updatedAt"
        ) VALUES ($1,$2,'business_phone',$3,'SOURCE_CONFIRMED',NULL,$4,$5,$6,$7,$8,NOW(),NOW())
        ON CONFLICT ("companyId", "contactType", value) DO UPDATE SET "updatedAt" = NOW()`,
        [cid, row.id, m.phone, SOURCE.code, SOURCE.sourceUrl, row.id, SOURCE.licenceId, new Date(snapshotDate)],
      );
      contacts++;
    }
  }
  return { inserted, updated, contacts };
}

async function main() {
  mkdirSync(checkpointDir, { recursive: true });
  let csv = csvPath ? resolve(csvPath) : null;
  if (zipPath) csv = await unzipCsv(resolve(zipPath));
  if (!csv || !existsSync(csv)) throw new Error("Provide --zip=… or --csv=…");

  const metrics = {
    source: SOURCE.code,
    licenceId: SOURCE.licenceId,
    licenceClass: SOURCE.licenceClass,
    file: basename(csv),
    limit,
    dry,
    scanned: 0,
    processed: 0,
    inserted: 0,
    updated: 0,
    rejected: 0,
    contactsPhone: 0,
    sample: [],
    startedAt: new Date().toISOString(),
  };

  let client = null;
  if (!dry) {
    client = new pg.Client({ connectionString: dbUrl() });
    await client.connect();
  }

  const rl = createInterface({ input: createReadStream(csv), crlfDelay: Infinity });
  let headers = null;
  let batch = [];
  try {
    for await (const line of rl) {
      if (!headers) {
        headers = parseCsvLine(line);
        continue;
      }
      metrics.scanned++;
      const m = mapRow(headers, parseCsvLine(line));
      if (!m) {
        metrics.rejected++;
        continue;
      }
      if (metrics.processed >= limit) break;
      metrics.processed++;
      if (dry) {
        if (metrics.sample.length < 3) metrics.sample.push({ companyNumber: m.companyNumber, legalName: m.legalName, jurisdiction: m.jurisdiction, phone: Boolean(m.phone) });
        continue;
      }
      batch.push(m);
      if (batch.length >= batchSize) {
        const r = await upsertBatch(client, batch);
        metrics.inserted += r.inserted;
        metrics.updated += r.updated;
        metrics.contactsPhone += r.contacts;
        batch = [];
        if (metrics.processed % 2000 === 0) console.log(JSON.stringify({ progress: "nppes", ...metrics, sample: undefined }));
      }
    }
    if (batch.length && !dry) {
      const r = await upsertBatch(client, batch);
      metrics.inserted += r.inserted;
      metrics.updated += r.updated;
      metrics.contactsPhone += r.contacts;
    }
  } finally {
    if (client) await client.end();
  }

  metrics.finishedAt = new Date().toISOString();
  const out = resolve(checkpointDir, "cms-nppes-metrics.json");
  writeFileSync(out, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
  console.log("metrics", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
