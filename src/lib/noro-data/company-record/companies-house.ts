import { sharedCompanyId } from "./id";

export const COMPANIES_HOUSE_SOURCE = "Companies House";
export const COMPANIES_HOUSE_ATTRIBUTION =
  "Contains public sector information from Companies House. Attribution is required. Bulk download and resale are off.";

export type CompaniesHouseRecord = {
  legalName: string;
  status: string;
  /** Optional fields from the live API. Fixtures may leave them out. */
  companyType?: string | null;
  incorporatedOn?: string | null;
  registeredAddress?: string | null;
};

export type CompaniesHouseReader = (companyNumber: string) => Promise<CompaniesHouseRecord | null>;

export type CompaniesHouseProfile = {
  companyId: string;
  companyNumber: string;
  legalName: string;
  status: string;
  companyType: string | null;
  incorporatedOn: string | null;
  registeredAddress: string | null;
  country: "GB";
  registry: "CH";
  sourceCode: "uk_ch";
  source: typeof COMPANIES_HOUSE_SOURCE;
  sourceUrl: string;
  retrievedAt: string;
  attribution: typeof COMPANIES_HOUSE_ATTRIBUTION;
  fromStoredRecord: boolean;
};

export type CompaniesHouseStore = {
  get(companyNumber: string): CompaniesHouseProfile | null;
  save(profile: CompaniesHouseProfile): void;
};

/** Eight-digit numbers keep their leading zeros. Prefixed numbers such as SC123456 stay as issued. */
export function ukCompanyNumber(raw: string): string | null {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (/^\d{1,8}$/.test(compact)) return compact.padStart(8, "0");
  if (/^[A-Z]{2}\d{6}$/.test(compact)) return compact;
  return null;
}

export function companiesHouseCompanyId(companyNumber: string): string | null {
  const number = ukCompanyNumber(companyNumber);
  if (!number) return null;
  return sharedCompanyId({ country: "GB", registry: "CH", companyNumber: number });
}

export function createMemoryCompaniesHouseStore(): CompaniesHouseStore {
  const rows = new Map<string, CompaniesHouseProfile>();
  return {
    get(companyNumber: string) {
      const number = ukCompanyNumber(companyNumber);
      return number ? rows.get(number) ?? null : null;
    },
    save(profile: CompaniesHouseProfile) {
      rows.set(profile.companyNumber, { ...profile, fromStoredRecord: false });
    },
  };
}

export function companiesHouseSourceUrl(companyNumber: string): string {
  return `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(companyNumber)}`;
}

/**
 * Read one UK company. A second call for the same number returns the stored profile
 * and does not call the reader again. This function never opens a network connection.
 */
export async function lookupCompaniesHouse(input: {
  companyNumber: string;
  retrievedAt: string;
  read?: CompaniesHouseReader;
  store: CompaniesHouseStore;
}): Promise<
  | { ok: true; profile: CompaniesHouseProfile }
  | { ok: false; reason: "invalid_company_number" | "key_required" | "not_found" }
> {
  const number = ukCompanyNumber(input.companyNumber);
  const companyId = number ? companiesHouseCompanyId(number) : null;
  if (!number || !companyId) return { ok: false, reason: "invalid_company_number" };

  const stored = input.store.get(number);
  if (stored) return { ok: true, profile: { ...stored, fromStoredRecord: true } };
  if (!input.read) return { ok: false, reason: "key_required" };

  const found = await input.read(number);
  if (!found) return { ok: false, reason: "not_found" };
  const profile: CompaniesHouseProfile = {
    companyId,
    companyNumber: number,
    legalName: found.legalName,
    status: found.status,
    companyType: found.companyType ?? null,
    incorporatedOn: found.incorporatedOn ?? null,
    registeredAddress: found.registeredAddress ?? null,
    country: "GB",
    registry: "CH",
    sourceCode: "uk_ch",
    source: COMPANIES_HOUSE_SOURCE,
    sourceUrl: companiesHouseSourceUrl(number),
    retrievedAt: input.retrievedAt,
    attribution: COMPANIES_HOUSE_ATTRIBUTION,
    fromStoredRecord: false,
  };
  input.store.save(profile);
  return { ok: true, profile };
}
