import type { RegistryRepository, RegistrySearchQuery, RegistrySearchResult, RegistryCompany } from "./types";

export const COMPANY_DATA_MAX_LIMIT = 25;
export const COMPANY_DATA_MAX_OFFSET = 1000;
export const COMPANY_DATA_MIN_Q = 3;

export function parseSearchInput(input: Record<string, unknown>): {
  ok: true;
  query: RegistrySearchQuery;
} | {
  ok: false;
  code: string;
  message: string;
} {
  const q = typeof input.q === "string" ? input.q.trim() : "";
  const companyNumber = typeof input.companyNumber === "string" ? input.companyNumber.trim() : "";
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const jurisdiction = typeof input.jurisdiction === "string" ? input.jurisdiction.trim() : "";
  const country = typeof input.country === "string" ? input.country.trim() : "";
  const sourceCode = typeof input.sourceCode === "string" ? input.sourceCode.trim() : "";

  let limit = 10;
  if (input.limit != null) {
    const n = Number(input.limit);
    if (!Number.isInteger(n) || n < 1 || n > COMPANY_DATA_MAX_LIMIT) {
      return { ok: false, code: "invalid_query", message: `limit must be an integer 1–${COMPANY_DATA_MAX_LIMIT}` };
    }
    limit = n;
  }
  let offset = 0;
  if (input.offset != null) {
    const n = Number(input.offset);
    if (!Number.isInteger(n) || n < 0 || n > COMPANY_DATA_MAX_OFFSET) {
      return { ok: false, code: "invalid_query", message: `offset must be an integer 0–${COMPANY_DATA_MAX_OFFSET}` };
    }
    offset = n;
  }

  if (!q && !companyNumber && !id) {
    return {
      ok: false,
      code: "invalid_query",
      message: "Provide q (≥3 chars), companyNumber, or id. Bulk listing is not allowed.",
    };
  }
  if (q && q.length < COMPANY_DATA_MIN_Q) {
    return { ok: false, code: "invalid_query", message: `q must be at least ${COMPANY_DATA_MIN_Q} characters` };
  }

  return {
    ok: true,
    query: {
      q: q || undefined,
      companyNumber: companyNumber || undefined,
      jurisdiction: jurisdiction || undefined,
      country: country || undefined,
      sourceCode: sourceCode || undefined,
      limit,
      offset,
    },
  };
}

export async function searchCompanies(
  repo: RegistryRepository,
  query: RegistrySearchQuery,
): Promise<RegistrySearchResult> {
  return repo.search(query);
}

export async function getCompany(repo: RegistryRepository, id: string): Promise<RegistryCompany | null> {
  if (!id || id.length > 200) return null;
  return repo.getById(id);
}

export const CORPUS_META = {
  kind: "us_legal_entity_registry",
  contactFields: false,
  note: "Measured corpus has no email, phone, website, domain, or named-contact fields. Do not treat SOURCE_ATTRIBUTED registry fields as mailbox-verified.",
} as const;
