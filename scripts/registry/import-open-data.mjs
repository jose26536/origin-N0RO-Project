#!/usr/bin/env node
/**
 * Import APPROVED Socrata / open-data portals into NoroRegistryCompany (scratch DB only).
 * Sources: co, ct, pa, or, dc (public-domain / CC BY open portals).
 *
 * Usage:
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-open-data.mjs --source=co --limit=5000
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-open-data.mjs --source=co --dry-run --limit=20
 *   REGISTRY_DATABASE_URL=… node scripts/registry/import-open-data.mjs --source=co --file=/path/sample.json
 *
 * Does not purchase paid SOS feeds. Does not write contacts unless source exposes email
 * and licence is APPROVED — then status is DISCOVERED / SOURCE_CONFIRMED only.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const m = a.replace(/^--/, "").split("=");
    return [m[0], m[1] ?? "true"];
  }),
);

const source = String(args.get("source") || "").toLowerCase();
const dry = args.has("dry-run");
const limit = args.has("limit") ? Number(args.get("limit")) : 5000;
const startOffset = Math.max(0, Number(args.get("offset") || 0));
const pageSize = Math.min(1000, Math.max(1, Number(args.get("page-size") || 500)));
const file = args.get("file");
const checkpointDir = process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");
const retrievedAt = args.get("retrieved-at") || new Date().toISOString().slice(0, 10);
const snapshotDate = args.get("snapshot-date") || retrievedAt;

/** @type {Record<string, any>} */
const PROFILES = {
  co: {
    code: "us_co",
    jurisdiction: "CO",
    country: "US",
    licenceId: "us-co-public-domain",
    licenceClass: "APPROVED",
    label: "Colorado Business Entities (data.colorado.gov)",
    datasetId: "4ykn-tg5h",
    api: "https://data.colorado.gov/resource/4ykn-tg5h.json",
    sourceUrl: "https://data.colorado.gov/Business/Business-Entities-in-Colorado/4ykn-tg5h",
    tags: ["colorado_open_data", "public_domain"],
    map(row) {
      const id = String(row.entityid ?? "").trim();
      const name = String(row.entityname ?? "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: id,
        legalName: name,
        status: String(row.entitystatus || "Unknown"),
        companyType: String(row.entitytype || ""),
        incorporationDate: row.entityformdate ? String(row.entityformdate).slice(0, 10) : null,
        address: {
          line1: row.principaladdress1 || "",
          line2: row.principaladdress2 || "",
          postTown: row.principalcity || "",
          region: row.principalstate || "CO",
          postcode: row.principalzipcode || "",
          country: row.principalcountry || "US",
        },
        email: null,
        facts: {
          jurisdictionOfFormation: row.jurisdictonofformation || null,
          agentOrganization: row.agentorganizationname || null,
        },
      };
    },
  },
  ct: {
    code: "us_ct",
    jurisdiction: "CT",
    country: "US",
    licenceId: "us-ct-public-domain",
    licenceClass: "APPROVED",
    label: "Connecticut Business Registry Master (data.ct.gov)",
    datasetId: "n7gp-d28j",
    api: "https://data.ct.gov/resource/n7gp-d28j.json",
    sourceUrl: "https://data.ct.gov/Business/Connecticut-Business-Registry-Business-Master/n7gp-d28j",
    tags: ["connecticut_open_data", "public_domain"],
    map(row) {
      // Current SODA columns (2026-10): id, name, status, accountnumber, date_registration, mailing_address, …
      const id = String(row.accountnumber ?? row.business_id ?? row.businessid ?? row.id ?? "").trim();
      const name = String(row.name ?? row.business_name ?? row.businessname ?? "").trim();
      if (!id || !name) return null;
      const email = String(row.email ?? row.business_email ?? row.business_email_address ?? "").trim() || null;
      const mailing = String(row.mailing_address || "");
      // mailing_address often comma-joined; keep raw in facts
      return {
        companyNumber: id,
        legalName: name,
        status: String(row.status ?? row.account_status ?? "Unknown"),
        companyType: String(row.business_type ?? row.type ?? ""),
        incorporationDate: (row.date_registration || row.registration_date)
          ? String(row.date_registration || row.registration_date).slice(0, 10)
          : null,
        address: {
          line1: row.address_1 || row.billing_street || mailing.split(",")[0] || "",
          postTown: row.city || row.billing_city || "",
          region: row.state || "CT",
          postcode: row.zip || row.billing_zip || "",
          country: "US",
        },
        email,
        facts: {
          mailingAddress: mailing || null,
          womanOwned: row.woman_owned_organization || null,
          veteranOwned: row.veteran_owned_organization || null,
          minorityOwned: row.minority_owned_organization || null,
        },
      };
    },
  },
  pa: {
    code: "us_pa",
    jurisdiction: "PA",
    country: "US",
    licenceId: "us-pa-public-domain",
    licenceClass: "APPROVED",
    label: "Pennsylvania Business Filings open data",
    datasetId: "xvd7-5r2c",
    api: "https://data.pa.gov/resource/xvd7-5r2c.json",
    sourceUrl: "https://data.pa.gov/Business/Businesses/xvd7-5r2c",
    tags: ["pennsylvania_open_data", "public_domain"],
    map(row) {
      const id = String(row.filing_number ?? row.entity_number ?? row.id ?? "").trim();
      const name = String(row.business_name ?? row.entity_name ?? row.name ?? "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: id,
        legalName: name,
        status: String(row.status || row.entity_status || "Unknown"),
        companyType: String(row.entity_type || row.business_type || ""),
        incorporationDate: row.date_of_formation
          ? String(row.date_of_formation).slice(0, 10)
          : null,
        address: {
          line1: row.address_line_1 || row.street_address || "",
          postTown: row.city || "",
          region: row.state || "PA",
          postcode: row.zip_code || row.zip || "",
          country: "US",
        },
        email: null,
        facts: {},
      };
    },
  },
  or: {
    code: "us_or",
    jurisdiction: "OR",
    country: "US",
    licenceId: "us-or-open-data",
    licenceClass: "APPROVED",
    label: "Oregon Active Businesses (data.oregon.gov)",
    datasetId: "tckn-sxa6",
    api: "https://data.oregon.gov/resource/tckn-sxa6.json",
    sourceUrl: "https://data.oregon.gov/business/Active-Businesses-ALL/tckn-sxa6",
    tags: ["oregon_open_data"],
    map(row) {
      const id = String(row.registry_number ?? row.business_id ?? "").trim();
      const name = String(row.business_name ?? row.name ?? "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: id,
        legalName: name,
        status: String(row.entity_status || row.status || "Active"),
        companyType: String(row.entity_type || ""),
        incorporationDate: row.registry_date ? String(row.registry_date).slice(0, 10) : null,
        address: {
          line1: row.address || row.address_1 || "",
          postTown: row.city || "",
          region: row.state || "OR",
          postcode: row.zip || "",
          country: "US",
        },
        email: null,
        facts: {},
      };
    },
  },
  dc: {
    code: "us_dc",
    jurisdiction: "DC",
    country: "US",
    licenceId: "us-dc-cc-by-4",
    licenceClass: "APPROVED",
    label: "DC Corporate Registration (opendata.dc.gov)",
    datasetId: "corporate-registration",
    api: "https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCGIS_DATA_PROPERTY_AND_OWNERSHIP_VIEW/MapServer/0/query",
    // Prefer Socrata-style if available; fallback handled in fetch
    socrata: "https://opendata.dc.gov/api/v3/datasets/corporate-registration/query?where=1=1&outFields=*&resultRecordCount=",
    sourceUrl: "https://opendata.dc.gov/datasets/DCGIS::corporate-registration",
    tags: ["dc_open_data", "cc_by_4"],
    map(row) {
      const attrs = row.attributes || row;
      const id = String(attrs.FILE_NUMBER || attrs.file_number || attrs.OBJECTID || "").trim();
      const name = String(attrs.BUSINESS_NAME || attrs.business_name || attrs.NAME || "").trim();
      if (!id || !name) return null;
      const email = String(attrs.EMAIL || attrs.email || "").trim() || null;
      return {
        companyNumber: id,
        legalName: name,
        status: String(attrs.STATUS || attrs.status || "Unknown"),
        companyType: String(attrs.ENTITY_TYPE || attrs.entity_type || ""),
        incorporationDate: null,
        address: {
          line1: attrs.ADDRESS || attrs.address || "",
          postTown: "WASHINGTON",
          region: "DC",
          postcode: attrs.ZIPCODE || attrs.zip || "",
          country: "US",
        },
        email,
        facts: {},
      };
    },
  },
  ia: {
    code: "us_ia",
    jurisdiction: "IA",
    country: "US",
    licenceId: "us-ia-cc-by-4",
    licenceClass: "APPROVED",
    label: "Active Iowa Business Entities (data.iowa.gov / IDH 554)",
    datasetId: "554",
    api: "https://idh-be.iowa.gov/api/v1/datasets/554/rows.json",
    sourceUrl: "https://data.iowa.gov/catalog/dataset/554",
    tags: ["iowa_open_data", "cc_by_4"],
    map(row) {
      const id = String(row.corp_number ?? row.corporation_number ?? "").trim();
      const name = String(row.legal_name ?? row.business_name ?? "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: id,
        legalName: name,
        status: "Active",
        companyType: String(row.corporation_type || ""),
        incorporationDate: row.effective_date ? String(row.effective_date).slice(0, 10) : null,
        address: {
          line1: row.ho_address_1 || row.ra_address_1 || "",
          line2: row.ho_address_2 || "",
          postTown: row.ho_city || row.ra_city || "",
          region: row.ho_state || row.ra_state || "IA",
          postcode: row.ho_zip || row.ra_zip || "",
          country: "US",
        },
        email: null,
        facts: {
          registeredAgent: row.registered_agent || null,
          raAddress1: row.ra_address_1 || null,
        },
      };
    },
  },
  nyc_lob: {
    code: "us_nyc_lob",
    jurisdiction: "NY",
    country: "US",
    licenceId: "us-nyc-open-data-tou",
    licenceClass: "APPROVED",
    label: "NYC Legally Operating Businesses (data.cityofnewyork.us w7w3-xahh)",
    datasetId: "w7w3-xahh",
    api: "https://data.cityofnewyork.us/resource/w7w3-xahh.json",
    sourceUrl: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
    tags: ["nyc_open_data", "business_license"],
    map(row) {
      const id = String(row.license_nbr ?? row.license_number ?? row.dcl_license_number ?? "").trim();
      const name = String(row.business_name ?? row.business_name_2 ?? row.dba ?? "").trim();
      if (!id || !name) return null;
      // Prefix to avoid colliding with NY DOS Active Corporations entity numbers
      const companyNumber = `NYC-LOB-${id}`;
      const phone = String(row.contact_phone || "").trim() || null;
      return {
        companyNumber,
        legalName: name,
        status: String(row.license_status ?? row.status ?? "Unknown"),
        companyType: String(row.business_category || row.license_type || "LicensedBusiness"),
        incorporationDate: row.license_creation_date
          ? String(row.license_creation_date).slice(0, 10)
          : null,
        address: {
          line1: [row.address_building, row.address_street_name].filter(Boolean).join(" ") || row.address_city || "",
          postTown: row.address_city || "NEW YORK",
          region: "NY",
          postcode: row.address_zip || "",
          country: "US",
        },
        email: null,
        phone,
        facts: {
          licenseCategory: row.business_category || null,
          licenseType: row.license_type || null,
          borough: row.address_borough || null,
          businessUniqueId: row.business_unique_id || null,
        },
      };
    },
  },
  la_biz: {
    code: "us_la_biz",
    jurisdiction: "CA",
    country: "US",
    licenceId: "us-la-cc0",
    licenceClass: "APPROVED",
    label: "City of Los Angeles Active Businesses (data.lacity.org 6rrh-rzua)",
    datasetId: "6rrh-rzua",
    api: "https://data.lacity.org/resource/6rrh-rzua.json",
    sourceUrl: "https://data.lacity.org/Administration-Finance/Listing-of-Active-Businesses/6rrh-rzua",
    tags: ["la_open_data", "cc0", "business_license"],
    map(row) {
      const id = String(row.location_account ?? "").trim();
      const name = String(row.business_name ?? "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: `LA-BIZ-${id}`,
        legalName: name,
        status: "Active",
        companyType: String(row.primary_naics_description || row.naics || "Business"),
        incorporationDate: row.location_start_date ? String(row.location_start_date).slice(0, 10) : null,
        address: {
          line1: row.street_address || "",
          postTown: row.city || "LOS ANGELES",
          region: "CA",
          postcode: row.zip_code || "",
          country: "US",
        },
        email: null,
        facts: {
          naics: row.naics || null,
          naicsDescription: row.primary_naics_description || null,
          councilDistrict: row.council_district || null,
        },
      };
    },
  },
  sf_biz: {
    code: "us_sf_biz",
    jurisdiction: "CA",
    country: "US",
    licenceId: "us-sf-pddl",
    licenceClass: "APPROVED",
    label: "San Francisco Registered Business Locations (data.sfgov.org g8m3-pdis)",
    datasetId: "g8m3-pdis",
    api: "https://data.sfgov.org/resource/g8m3-pdis.json",
    sourceUrl: "https://data.sfgov.org/Economy-and-Community/Registered-Business-Locations-San-Francisco/g8m3-pdis",
    tags: ["sf_open_data", "pddl", "business_license"],
    map(row) {
      const id = String(row.uniqueid ?? row.certificate_number ?? "").trim();
      const name = String(row.dba_name || row.ownership_name || "").trim();
      if (!id || !name) return null;
      return {
        companyNumber: `SF-BIZ-${id}`,
        legalName: name,
        status: "Registered",
        companyType: String(row.self_reported_naics_code || "Business"),
        incorporationDate: row.dba_start_date ? String(row.dba_start_date).slice(0, 10) : null,
        address: {
          line1: row.full_business_address || "",
          postTown: row.city || "SAN FRANCISCO",
          region: row.state || "CA",
          postcode: row.business_zip || "",
          country: "US",
        },
        email: null,
        facts: {
          certificateNumber: row.certificate_number || null,
          ownershipName: row.ownership_name || null,
          naics: row.self_reported_naics_code || null,
        },
      };
    },
  },
  boston_lic: {
    code: "us_boston_lic",
    jurisdiction: "MA",
    country: "US",
    licenceId: "us-boston-pddl",
    licenceClass: "APPROVED",
    label: "Boston Licensing Board Licenses (data.boston.gov)",
    datasetId: "licensing-board-licenses",
    api: null,
    sourceUrl: "https://data.boston.gov/dataset/licensing-board-licenses",
    tags: ["boston_open_data", "pddl", "business_license"],
    map(row) {
      const id = String(row.license_num || row.license_number || row.licensenumber || row.objectid || "").trim();
      const name = String(row.business_name || row.dba_name || row.dba || row.applicant || "").trim();
      if (!id || !name) return null;
      const phone = String(row.day_phone || row.evening_phone || row.phone || "").trim() || null;
      return {
        companyNumber: `BOS-LIC-${id}`,
        legalName: name,
        status: String(row.status || row.license_status || "Unknown"),
        companyType: String(row.license_category || row.license_type || "LicensedBusiness"),
        incorporationDate: row.issued ? String(row.issued).slice(0, 10) : null,
        address: {
          line1: row.address || row.street_address || "",
          postTown: row.city || "BOSTON",
          region: row.state || "MA",
          postcode: row.zip || row.zipcode || "",
          country: "US",
        },
        email: null,
        phone,
        facts: {
          dbaName: row.dba_name || null,
          licenseType: row.license_type || null,
          licenseCategory: row.license_category || null,
          manager: row.manager || null,
        },
      };
    },
  },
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
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED|LLP|LP|PLC)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rowId(profile, companyNumber) {
  return createHash("sha256").update(`${profile.code}:${companyNumber}`).digest("hex").slice(0, 32);
}

async function fetchPage(profile, offset, want) {
  const size = Math.max(1, Math.min(pageSize, want));
  if (source === "dc") {
    const url = `https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCGIS_DATA_PROPERTY_AND_OWNERSHIP_VIEW/MapServer/45/query?where=1%3D1&outFields=*&resultOffset=${offset}&resultRecordCount=${size}&f=json`;
    const res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "NORORegistryImporter/1.0 (+https://n0ro.com)" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`dc_http_${res.status}`);
    const json = await res.json();
    return json.features || [];
  }
  if (source === "ia") {
    // Iowa Data Hub: offset/limit query params (Socrata-like)
    const url = new URL(profile.api);
    url.searchParams.set("$limit", String(size));
    url.searchParams.set("$offset", String(offset));
    const res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "NORORegistryImporter/1.0 (+https://n0ro.com)" },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`ia_http_${res.status}`);
    const json = await res.json();
    if (Array.isArray(json)) return json;
    return json.data || json.rows || json.results || [];
  }
  const url = new URL(profile.api);
  url.searchParams.set("$limit", String(size));
  url.searchParams.set("$offset", String(offset));
  if (source === "co") url.searchParams.set("$order", "entityid");
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "NORORegistryImporter/1.0 (+https://n0ro.com)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${source}_http_${res.status}`);
  return res.json();
}

async function upsertBatch(client, profile, mapped) {
  if (!mapped.length) return;
  // Collapse duplicate companyNumbers within the same batch (PA open data has multi-county rows)
  const byKey = new Map();
  for (const m of mapped) byKey.set(m.companyNumber, m);
  mapped = [...byKey.values()];
  const values = [];
  const params = [];
  let i = 1;
  for (const m of mapped) {
    const id = rowId(profile, m.companyNumber);
    const cols = [
      id,
      profile.jurisdiction,
      m.companyNumber,
      m.legalName,
      norm(m.legalName),
      m.status,
      m.companyType || "",
      m.incorporationDate,
      JSON.stringify(m.address || {}),
      JSON.stringify({
        ...(m.facts || {}),
        usageRestrictions: `${profile.licenceClass}: ${profile.licenceId}`,
        retrievedAt,
        datasetDate: snapshotDate,
      }),
      "{}",
      true,
      profile.label,
      profile.sourceUrl,
      profile.licenceId,
      snapshotDate,
      profile.tags,
      profile.country,
      profile.code,
      m.companyNumber,
      new Date(),
      "active",
      new Date(),
    ];
    const placeholders = cols.map(() => `$${i++}`);
    values.push(`(${placeholders.join(",")})`);
    params.push(...cols);
  }
  const sql = `
    INSERT INTO "NoroRegistryCompany" (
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
      "sourceUrl" = EXCLUDED."sourceUrl",
      "licenceId" = EXCLUDED."licenceId",
      "snapshotDate" = EXCLUDED."snapshotDate",
      "datasetTags" = EXCLUDED."datasetTags",
      "lastSeenAt" = EXCLUDED."lastSeenAt",
      "updatedAt" = EXCLUDED."updatedAt"
  `;
  await client.query(sql, params);
}

async function upsertContacts(client, profile, companyId, email, phone) {
  if (profile.licenceClass !== "APPROVED") return 0;
  let n = 0;
  if (email) {
    const id = createHash("sha256").update(`${companyId}:email:${email.toLowerCase()}`).digest("hex").slice(0, 32);
    await client.query(
      `INSERT INTO "NoroRegistryContact" (
        id, "companyId", "contactType", value, status, "verifiedAt", "sourceCode", "sourceUrl",
        "sourceRecordId", "licenceId", "retrievedAt", "createdAt", "updatedAt"
      ) VALUES ($1,$2,'business_email',$3,'SOURCE_CONFIRMED',NULL,$4,$5,$6,$7,$8,NOW(),NOW())
      ON CONFLICT ("companyId", "contactType", value) DO UPDATE SET
        status = EXCLUDED.status,
        "sourceUrl" = EXCLUDED."sourceUrl",
        "retrievedAt" = EXCLUDED."retrievedAt",
        "updatedAt" = NOW()`,
      [id, companyId, email.toLowerCase(), profile.code, profile.sourceUrl, companyId, profile.licenceId, new Date()],
    );
    n++;
  }
  if (phone) {
    const id = createHash("sha256").update(`${companyId}:phone:${phone}`).digest("hex").slice(0, 32);
    await client.query(
      `INSERT INTO "NoroRegistryContact" (
        id, "companyId", "contactType", value, status, "verifiedAt", "sourceCode", "sourceUrl",
        "sourceRecordId", "licenceId", "retrievedAt", "createdAt", "updatedAt"
      ) VALUES ($1,$2,'business_phone',$3,'SOURCE_CONFIRMED',NULL,$4,$5,$6,$7,$8,NOW(),NOW())
      ON CONFLICT ("companyId", "contactType", value) DO UPDATE SET
        status = EXCLUDED.status,
        "sourceUrl" = EXCLUDED."sourceUrl",
        "retrievedAt" = EXCLUDED."retrievedAt",
        "updatedAt" = NOW()`,
      [id, companyId, phone, profile.code, profile.sourceUrl, companyId, profile.licenceId, new Date()],
    );
    n++;
  }
  return n;
}

async function main() {
  const profile = PROFILES[source];
  if (!profile) {
    console.error("Supported sources:", Object.keys(PROFILES).join(", "));
    process.exit(2);
  }
  if (profile.licenceClass !== "APPROVED") {
    throw new Error(`Source ${source} is ${profile.licenceClass}; refusing ingest`);
  }
  mkdirSync(checkpointDir, { recursive: true });
  const metrics = {
    source,
    licenceId: profile.licenceId,
    licenceClass: profile.licenceClass,
    limit,
    startOffset,
    dry,
    fetched: 0,
    upserted: 0,
    rejected: 0,
    contactsWritten: 0,
    startedAt: new Date().toISOString(),
  };

  let rows = [];
  if (file) {
    rows = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(rows)) rows = rows.features || rows.data || [];
    if (startOffset > 0) rows = rows.slice(startOffset);
    if (Number.isFinite(limit)) rows = rows.slice(0, limit);
  } else {
    let offset = startOffset;
    while (rows.length < limit) {
      const want = limit - rows.length;
      const page = await fetchPage(profile, offset, want);
      if (!page.length) break;
      rows.push(...page);
      offset += page.length;
      metrics.fetched = rows.length;
      console.log(JSON.stringify({ progress: "fetch", offset, got: page.length, total: rows.length }));
      if (page.length < Math.min(pageSize, want)) break;
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  const mapped = [];
  for (const raw of rows) {
    const m = profile.map(raw);
    if (!m) {
      metrics.rejected++;
      continue;
    }
    mapped.push(m);
  }
  metrics.fetched = rows.length;

  if (dry) {
    metrics.sample = mapped.slice(0, 3).map((m) => ({
      companyNumber: m.companyNumber,
      legalName: m.legalName,
      hasEmail: Boolean(m.email),
    }));
    console.log(JSON.stringify(metrics, null, 2));
    return;
  }

  const client = new pg.Client({ connectionString: dbUrl() });
  await client.connect();
  try {
    const batchSize = 100;
    for (let i = 0; i < mapped.length; i += batchSize) {
      const batch = mapped.slice(i, i + batchSize);
      await upsertBatch(client, profile, batch);
      for (const m of batch) {
        const written = await upsertContacts(
          client,
          profile,
          rowId(profile, m.companyNumber),
          m.email,
          m.phone,
        );
        metrics.contactsWritten += written;
      }
      metrics.upserted += batch.length;
      console.log(JSON.stringify({ progress: "upsert", upserted: metrics.upserted }));
    }
  } finally {
    await client.end();
  }

  metrics.finishedAt = new Date().toISOString();
  const out = resolve(checkpointDir, `open-data-${source}-metrics.json`);
  writeFileSync(out, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics, null, 2));
  console.log("metrics", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
