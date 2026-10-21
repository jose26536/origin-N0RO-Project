import { normaliseName } from "./normalize.mjs";

export const FL_RECORD_LENGTH = 1440;

function flSlice(line, start1, len) {
  return line.slice(start1 - 1, start1 - 1 + len).trim();
}

export function parseFlDate(mmddyyyy) {
  const t = String(mmddyyyy || "").trim();
  if (!/^\d{8}$/.test(t)) return null;
  return `${t.slice(4, 8)}-${t.slice(0, 2)}-${t.slice(2, 4)}`;
}

/**
 * Map one fixed-width Sunbiz corporate line.
 * Returns null (malformed), { skip: true } (filtered), or a registry row.
 * Never treat ZIP/file size as an active-company count — filter statusCode === "A".
 */
export function mapFlLine(line, snapshotDate, profile, retrievedAt, activeOnly) {
  if (!line || line.length < 220) return null;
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
    nameNormalised: normaliseName(name),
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
