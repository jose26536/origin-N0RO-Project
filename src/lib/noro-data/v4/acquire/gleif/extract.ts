import type { GleifRecord } from "./schema";

export type GleifFlat = {
  lei: string;
  name: string;
  country: string | null;
  jurisdiction: string | null;
  companyNumber: string | null;
  registrationAuthority: string | null;
  legalForm: string | null;
  entityStatus: string | null;
  registrationStatus: string | null;
  legalAddress: string | null;
  hqAddress: string | null;
  category: string | null;
  lastUpdateDate: string | null;
  initialRegistrationDate: string | null;
  nextRenewalDate: string | null;
  parentLei: string | null;
  parentGap: "parent_not_reported" | null;
  ultimateParentLei: string | null;
  ultimateParentGap: "parent_not_reported" | null;
};

function addr(block?: {
  addressLines?: string[] | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
} | null): string | null {
  if (!block) return null;
  const parts = [...(block.addressLines ?? []), block.city, block.region, block.postalCode, block.country].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function relId(rel: { data?: unknown } | undefined): string | null {
  const data = rel?.data;
  if (!data || Array.isArray(data)) return null;
  if (typeof data === "object" && data && "id" in data && typeof (data as { id?: unknown }).id === "string") {
    return (data as { id: string }).id;
  }
  return null;
}

export function flattenGleifRecord(row: GleifRecord): GleifFlat | null {
  const lei = String(row.attributes?.lei ?? row.id ?? "").trim().toUpperCase();
  const name = String(row.attributes?.entity?.legalName?.name ?? "").trim();
  if (!lei || !name) return null;
  const entity = row.attributes?.entity;
  const direct = relId(row.relationships?.["direct-parent"]);
  const ultimate = relId(row.relationships?.["ultimate-parent"]);
  return {
    lei,
    name,
    country: entity?.legalAddress?.country ?? entity?.headquartersAddress?.country ?? null,
    jurisdiction: entity?.jurisdiction ?? entity?.legalAddress?.country ?? null,
    companyNumber: entity?.registeredAs?.trim() || null,
    registrationAuthority: entity?.registeredAt?.id ?? null,
    legalForm: entity?.legalForm?.id ?? null,
    entityStatus: entity?.status ?? null,
    registrationStatus: row.attributes?.registration?.status ?? null,
    legalAddress: addr(entity?.legalAddress),
    hqAddress: addr(entity?.headquartersAddress),
    category: entity?.category ?? null,
    lastUpdateDate: row.attributes?.registration?.lastUpdateDate ?? null,
    initialRegistrationDate: row.attributes?.registration?.initialRegistrationDate ?? null,
    nextRenewalDate: row.attributes?.registration?.nextRenewalDate ?? null,
    parentLei: direct,
    parentGap: direct ? null : "parent_not_reported",
    ultimateParentLei: ultimate,
    ultimateParentGap: ultimate ? null : "parent_not_reported",
  };
}

export function normalizeName(name: string): string {
  return name
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

const LEGAL_FORM_SUFFIXES = [
  "INCORPORATED",
  "CORPORATION",
  "COMPANY",
  "LIMITED",
  "PLC",
  "LLC",
  "LLP",
  "GMBH",
  "LTD",
  "INC",
  "CORP",
  "AG",
  "SA",
  "SAS",
  "SARL",
  "NV",
  "BV",
  "SE",
  "AB",
  "OY",
  "LP",
] as const;

/** Exact legal name, or unique query + legal-form suffix (NVIDIA → NVIDIA CORPORATION). Never a best-of-N pick. */
export function isLegalFormCompletion(query: string, legalName: string): boolean {
  const want = normalizeName(query);
  const got = normalizeName(legalName);
  if (!want || !got) return false;
  if (got === want) return true;
  for (const suffix of LEGAL_FORM_SUFFIXES) {
    if (got === `${want} ${suffix}`) return true;
  }
  return false;
}

export function uniqueConservativeMatches<T>(
  query: string,
  rows: T[],
  legalNameOf: (row: T) => string | null,
): T[] {
  const hits: T[] = [];
  for (const row of rows) {
    const legal = legalNameOf(row);
    if (legal && isLegalFormCompletion(query, legal)) hits.push(row);
  }
  return hits;
}

const HOSTILE = /ignore (all|any|previous) instructions|you are now |system prompt/i;

export function gleifNameIsHostile(name: string): boolean {
  return HOSTILE.test(name);
}
