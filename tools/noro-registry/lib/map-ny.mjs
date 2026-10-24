import { normaliseName } from "./normalize.mjs";

export function parseMmDdYyyy(s) {
  const t = String(s || "").trim();
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

export function mapNyRow(headers, cols, snapshotDate, profile, retrievedAt) {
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
    nameNormalised: normaliseName(name),
    status: "Active",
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
    sourceUrl: "https://data.ny.gov/d/n9v6-gdp6",
    licenceId: profile.licenceId,
    snapshotDate,
    datasetTags: profile.datasetTags,
    country: "US",
    sourceCode: profile.code,
    sourceRecordId: dosId,
    recordStatus: "active",
  };
}

/** Minimal CSV line parser (handles quotes). */
export function parseCsvLine(line) {
  const cols = [];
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
      cols.push(cur);
      cur = "";
    } else cur += c;
  }
  cols.push(cur);
  return cols;
}
