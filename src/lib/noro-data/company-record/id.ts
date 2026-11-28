import { isValidLei, normalizeLei } from "../v4/acquire/gleif/lei";

/** Registry token in the shared id. Importer source codes stay as they are. */
const SOURCE_TO_REGISTRY: Record<string, string> = {
  us_ny: "NY",
  us_fl: "FL",
  us_sec: "SEC",
  uk_ch: "CH",
};

const REGISTRY_TO_SOURCE: Record<string, string> = {
  "US:NY": "us_ny",
  "US:FL": "us_fl",
  "US:SEC": "us_sec",
  "GB:CH": "uk_ch",
};

export function registryTokenForSource(sourceCode: string): string | null {
  return SOURCE_TO_REGISTRY[sourceCode] ?? null;
}

export function sourceCodeForRegistry(country: string, registry: string): string | null {
  const key = `${country.trim().toUpperCase()}:${registry.trim().toUpperCase()}`;
  return REGISTRY_TO_SOURCE[key] ?? null;
}

/**
 * One shared company id.
 * A valid LEI wins. Otherwise the id is COUNTRY:REGISTRY:officialNumber.
 * The official number is kept as stored, including leading zeros.
 */
export function sharedCompanyId(input: {
  lei?: string | null;
  country?: string | null;
  registry?: string | null;
  companyNumber?: string | null;
}): string | null {
  const lei = input.lei ? normalizeLei(input.lei) : "";
  if (lei && isValidLei(lei)) return lei;

  const country = (input.country ?? "").trim().toUpperCase();
  const registry = (input.registry ?? "").trim().toUpperCase();
  const companyNumber = (input.companyNumber ?? "").trim();
  if (!/^[A-Z]{2}$/.test(country)) return null;
  if (!/^[A-Z]{2,8}$/.test(registry)) return null;
  if (!/^[A-Z0-9][A-Z0-9-]{0,63}$/.test(companyNumber)) return null;
  return `${country}:${registry}:${companyNumber}`;
}

export function sharedCompanyIdFromRecord(row: {
  lei?: string | null;
  country: string;
  companyNumber: string;
  source: { sourceCode: string };
}): string | null {
  return sharedCompanyId({
    lei: row.lei,
    country: row.country,
    registry: registryTokenForSource(row.source.sourceCode),
    companyNumber: row.companyNumber,
  });
}
