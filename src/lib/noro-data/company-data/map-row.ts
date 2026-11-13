import type { RegistryCompany } from "./types";

type DbRow = {
  id: string;
  jurisdiction: string;
  companyNumber: string;
  legalName: string;
  nameNormalised: string;
  status: string;
  companyType: string;
  incorporationDate: string | null;
  registeredAddress: string;
  source: string;
  sourceUrl: string;
  licenceId: string;
  snapshotDate: string;
  datasetTags: string[] | null;
  updatedAt: Date | string;
  country: string;
  sourceCode: string;
  sourceRecordId: string | null;
  lastSeenAt: Date | string | null;
  facts?: string | null;
};

function leiFromFacts(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { lei?: unknown };
    return typeof parsed.lei === "string" && parsed.lei.trim() ? parsed.lei.trim() : null;
  } catch {
    return null;
  }
}

function parseAddress(raw: string): unknown {
  const t = (raw ?? "").trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return { raw: t };
  }
}

function iso(v: Date | string | null | undefined): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
}

export function mapRegistryRow(row: DbRow): RegistryCompany {
  const address = parseAddress(row.registeredAddress);
  const addressEmpty =
    address == null ||
    (typeof address === "object" && address !== null && Object.keys(address as object).length === 0);
  return {
    id: row.id,
    legalName: row.legalName,
    nameNormalised: row.nameNormalised,
    jurisdiction: row.jurisdiction,
    companyNumber: row.companyNumber,
    lei: leiFromFacts(row.facts),
    country: row.country,
    status: row.status,
    companyType: row.companyType,
    incorporationDate: row.incorporationDate,
    registeredAddress: address,
    source: {
      sourceCode: row.sourceCode,
      sourceName: row.source,
      sourceUrl: row.sourceUrl,
      sourceRecordId: row.sourceRecordId,
      licenceId: row.licenceId,
      datasetTags: row.datasetTags ?? [],
      snapshotDate: row.snapshotDate,
      updatedAt: iso(row.updatedAt) ?? "",
      lastSeenAt: iso(row.lastSeenAt),
    },
    fieldVerification: {
      legalName: "SOURCE_ATTRIBUTED",
      registeredAddress: addressEmpty ? "NOT_PRESENT" : "SOURCE_ATTRIBUTED",
      contacts: "NOT_PRESENT",
    },
    contacts: [],
  };
}
