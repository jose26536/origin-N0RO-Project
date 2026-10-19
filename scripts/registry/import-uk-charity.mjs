#!/usr/bin/env node
/**
 * Import Charity Commission for England and Wales public extract → NoroRegistryCompany.
 * Licence: Open Government Licence v3.0 (APPROVED). Scratch DB only.
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-uk-charity.mjs --zip=/tmp/.../publicextract.charity.zip --limit=25000
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-uk-charity.mjs --ndjson=/path/registered-main.ndjson --limit=50000
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-uk-charity.mjs --json=/path/publicextract.charity.json --dry-run --limit=20
 *
 * companyNumber = CHY-{registered_charity_number}[-L{linked}] to avoid colliding with UK CH numbers.
 * Contact fields (email/phone/web) written as SOURCE_CONFIRMED when present — never MAILBOX_VERIFIED.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, createReadStream, existsSync } from "node:fs";
import { resolve, basename } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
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
const jsonPath = args.get("json");
const ndjsonPath = args.get("ndjson");
const registeredOnly = !args.has("include-removed");
const mainOnly = !args.has("include-linked");
const writeContacts = !args.has("skip-contacts");
const snapshotDate = args.get("snapshot-date") || new Date().toISOString().slice(0, 10);
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");

const SOURCE = {
  code: "uk_charity",
  licenceId: "uk-ogl-v3",
  licenceClass: "APPROVED",
  label: "Charity Commission for England and Wales (public extract)",
  sourceUrl: "https://register-of-charities.charitycommission.gov.uk/en/sector-data/bulk-data",
  tags: ["uk_charity_commission", "ogl_v3"],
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
    .replace(/\b(LIMITED|LTD|PLC|LLP|TRUST|CHARITY|FOUNDATION|CIO)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function unzipJson(zip) {
  const outDir = resolve(checkpointDir, "uk-charity-extract");
  mkdirSync(outDir, { recursive: true });
  await new Promise((res, rej) => {
    const p = spawn("unzip", ["-o", "-j", zip, "*.json", "-d", outDir], { stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? res() : rej(new Error(`unzip exit ${code}`))));
  });
  return resolve(outDir, "publicextract.charity.json");
}

/**
 * Stream-parse a top-level JSON array without loading the whole file into V8.
 * Charity extract is ~500MB uncompressed.
 */
async function* iterateJsonArray(path) {
  const rl = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  let buf = "";
  let started = false;
  for await (const line of rl) {
    let chunk = line;
    if (!started) {
      const i = chunk.indexOf("[");
      if (i < 0) continue;
      chunk = chunk.slice(i + 1);
      started = true;
      // strip BOM already handled by utf8; drop leading whitespace
      chunk = chunk.replace(/^\uFEFF/, "").trimStart();
    }
    buf += chunk;
    // Objects are concatenated as },{ — split carefully
    let depth = 0;
    let inStr = false;
    let esc = false;
    let objStart = -1;
    for (let i = 0; i < buf.length; i++) {
      const c = buf[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') {
        inStr = true;
        continue;
      }
      if (c === "{") {
        if (depth === 0) objStart = i;
        depth++;
      } else if (c === "}") {
        depth--;
        if (depth === 0 && objStart >= 0) {
          const raw = buf.slice(objStart, i + 1);
          try {
            yield JSON.parse(raw);
          } catch {
            /* skip malformed */
          }
          objStart = -1;
        }
      } else if (c === "]" && depth === 0) {
        return;
      }
    }
    // retain incomplete tail
    if (objStart >= 0) buf = buf.slice(objStart);
    else {
      // keep last few chars in case of split tokens
      buf = buf.slice(Math.max(0, buf.length - 2));
    }
  }
}

function mapRecord(r) {
  const regNo = r.registered_charity_number;
  if (regNo == null) return null;
  const linked = Number(r.linked_charity_number || 0);
  if (mainOnly && linked !== 0) return null;
  if (registeredOnly && String(r.charity_registration_status) !== "Registered") return null;
  const name = String(r.charity_name || "").trim();
  if (!name) return null;
  const companyNumber = linked ? `CHY-${regNo}-L${linked}` : `CHY-${regNo}`;
  const email = String(r.charity_contact_email || "").trim() || null;
  const phone = String(r.charity_contact_phone || "").trim() || null;
  const web = String(r.charity_contact_web || "").trim() || null;
  const incorp = r.date_of_registration ? String(r.date_of_registration).slice(0, 10) : null;
  return {
    jurisdiction: "GB",
    companyNumber,
    legalName: name,
    nameNormalised: norm(name),
    status: String(r.charity_registration_status || "Unknown"),
    companyType: r.charity_is_cio ? "CIO" : String(r.charity_type || "Charity"),
    incorporationDate: incorp,
    registeredAddress: {
      line1: r.charity_contact_address1 || "",
      line2: r.charity_contact_address2 || "",
      postTown: r.charity_contact_address3 || "",
      county: r.charity_contact_address4 || "",
      postcode: r.charity_contact_postcode || "",
      country: "GB",
    },
    facts: {
      organisationNumber: r.organisation_number,
      registeredCharityNumber: regNo,
      linkedCharityNumber: linked,
      companyRegistrationNumber: r.charity_company_registration_number || null,
      reportingStatus: r.charity_reporting_status || null,
      latestIncome: r.latest_income ?? null,
      latestExpenditure: r.latest_expenditure ?? null,
      activities: r.charity_activities || null,
      usageRestrictions: `${SOURCE.licenceClass}: ${SOURCE.licenceId}`,
      retrievedAt: snapshotDate,
      datasetDate: snapshotDate,
      website: web,
    },
    email,
    phone,
    web,
  };
}

function rowId(companyNumber) {
  return createHash("sha256").update(`${SOURCE.code}:${companyNumber}`).digest("hex").slice(0, 32);
}

async function upsertCompany(client, m) {
  const id = rowId(m.companyNumber);
  const res = await client.query(
    `INSERT INTO "NoroRegistryCompany" (
      id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
      "incorporationDate", "registeredAddress", facts, flags, "inConservative", source, "sourceUrl",
      "licenceId", "snapshotDate", "datasetTags", country, "sourceCode", "sourceRecordId",
      "lastSeenAt", "recordStatus", "updatedAt"
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,'{}'::jsonb,true,$11,$12,$13,$14,$15::text[],'GB',$16,$17,NOW(),'active',NOW()
    )
    ON CONFLICT (jurisdiction, "companyNumber") DO UPDATE SET
      "legalName" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."legalName" ELSE "NoroRegistryCompany"."legalName" END,
      "nameNormalised" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."nameNormalised" ELSE "NoroRegistryCompany"."nameNormalised" END,
      status = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED.status ELSE "NoroRegistryCompany".status END,
      "companyType" = CASE WHEN "NoroRegistryCompany"."sourceCode" = $16 THEN EXCLUDED."companyType" ELSE "NoroRegistryCompany"."companyType" END,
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
      String(m.facts.registeredCharityNumber),
    ],
  );
  return res.rows[0];
}

async function upsertContact(client, companyId, type, value) {
  if (!value) return false;
  const id = createHash("sha256").update(`${companyId}:${type}:${value.toLowerCase()}`).digest("hex").slice(0, 32);
  await client.query(
    `INSERT INTO "NoroRegistryContact" (
      id, "companyId", "contactType", value, status, "verifiedAt", "sourceCode", "sourceUrl",
      "sourceRecordId", "licenceId", "retrievedAt", "createdAt", "updatedAt"
    ) VALUES ($1,$2,$3,$4,'SOURCE_CONFIRMED',NULL,$5,$6,$7,$8,$9,NOW(),NOW())
    ON CONFLICT ("companyId", "contactType", value) DO UPDATE SET
      status = EXCLUDED.status,
      "sourceUrl" = EXCLUDED."sourceUrl",
      "retrievedAt" = EXCLUDED."retrievedAt",
      "updatedAt" = NOW()`,
    [id, companyId, type, value, SOURCE.code, SOURCE.sourceUrl, companyId, SOURCE.licenceId, new Date(snapshotDate)],
  );
  return true;
}

async function* iterateNdjson(path) {
  const rl = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of rl) {
    const t = line.trim();
    if (!t) continue;
    try {
      yield JSON.parse(t);
    } catch {
      /* skip */
    }
  }
}

async function main() {
  mkdirSync(checkpointDir, { recursive: true });
  let path = ndjsonPath ? resolve(ndjsonPath) : jsonPath ? resolve(jsonPath) : null;
  const mode = ndjsonPath ? "ndjson" : "json-array";
  if (zipPath && !ndjsonPath) path = await unzipJson(resolve(zipPath));
  if (!path || !existsSync(path)) throw new Error("Provide --ndjson=… or --zip=… or --json=…");

  const metrics = {
    source: SOURCE.code,
    licenceId: SOURCE.licenceId,
    licenceClass: SOURCE.licenceClass,
    file: basename(path),
    mode,
    limit,
    dry,
    registeredOnly,
    mainOnly,
    processed: 0,
    inserted: 0,
    updated: 0,
    duplicatesSkipped: 0,
    rejected: 0,
    contactsEmail: 0,
    contactsPhone: 0,
    contactsWeb: 0,
    sample: [],
    startedAt: new Date().toISOString(),
  };

  let client = null;
  if (!dry) {
    client = new pg.Client({ connectionString: dbUrl() });
    await client.connect();
  }

  const iterator = mode === "ndjson" ? iterateNdjson(path) : iterateJsonArray(path);

  try {
    for await (const raw of iterator) {
      if (metrics.processed >= limit) break;
      const m = mapRecord(raw);
      if (!m) {
        metrics.rejected++;
        continue;
      }
      metrics.processed++;
      if (dry) {
        if (metrics.sample.length < 3) {
          metrics.sample.push({
            companyNumber: m.companyNumber,
            legalName: m.legalName,
            email: Boolean(m.email),
            phone: Boolean(m.phone),
            web: Boolean(m.web),
          });
        }
        continue;
      }
      const row = await upsertCompany(client, m);
      if (row?.was_insert) metrics.inserted++;
      else if (row?.sourceCode === SOURCE.code) metrics.updated++;
      else metrics.duplicatesSkipped++;

      if (writeContacts && row?.id) {
        if (m.email && (await upsertContact(client, row.id, "business_email", m.email.toLowerCase()))) metrics.contactsEmail++;
        if (m.phone && (await upsertContact(client, row.id, "business_phone", m.phone))) metrics.contactsPhone++;
        if (m.web && (await upsertContact(client, row.id, "website", m.web))) metrics.contactsWeb++;
      }
      if (metrics.processed % 2000 === 0) {
        console.log(JSON.stringify({ progress: "uk-charity", processed: metrics.processed, inserted: metrics.inserted, contactsEmail: metrics.contactsEmail, contactsPhone: metrics.contactsPhone, contactsWeb: metrics.contactsWeb }));
      }
    }
  } finally {
    if (client) await client.end();
  }

  metrics.finishedAt = new Date().toISOString();
  const out = resolve(checkpointDir, "uk-charity-metrics.json");
  writeFileSync(out, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
  console.log("metrics", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
