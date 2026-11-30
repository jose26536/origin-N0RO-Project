import type { CompaniesHouseReader, CompaniesHouseRecord } from "./companies-house";
import { ukCompanyNumber } from "./companies-house";

/**
 * Live Companies House client. Off unless COMPANIES_HOUSE_API_KEY is set.
 * The key is sent as HTTP Basic auth (key as user name, empty password), as the API requires.
 * Rate limit: 600 requests per 5 minutes per key.
 */
export const COMPANIES_HOUSE_API = "https://api.company-information.service.gov.uk";

export type CompaniesHouseSearchHit = {
  companyNumber: string;
  legalName: string;
  status: string | null;
  companyType: string | null;
  incorporatedOn: string | null;
  addressSnippet: string | null;
};

export type CompaniesHouseSearch = (query: string) => Promise<CompaniesHouseSearchHit[]>;

export type CompaniesHouseClient = {
  read: CompaniesHouseReader;
  search: CompaniesHouseSearch;
};

type Transport = (url: string, init?: RequestInit) => Promise<Response>;

export function companiesHouseApiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const key = (env.COMPANIES_HOUSE_API_KEY ?? "").trim();
  return key ? key : null;
}

export function createCompaniesHouseClient(input: {
  apiKey: string;
  fetchImpl?: Transport;
}): CompaniesHouseClient {
  const fetchImpl = input.fetchImpl ?? fetch;
  const auth = `Basic ${Buffer.from(`${input.apiKey}:`).toString("base64")}`;

  async function get(path: string): Promise<{ status: number; json: unknown }> {
    const res = await fetchImpl(`${COMPANIES_HOUSE_API}${path}`, {
      method: "GET",
      headers: { authorization: auth, accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  }

  return {
    async read(companyNumber: string): Promise<CompaniesHouseRecord | null> {
      const number = ukCompanyNumber(companyNumber);
      if (!number) return null;
      const got = await get(`/company/${encodeURIComponent(number)}`);
      if (got.status === 404) return null;
      if (got.status !== 200) throw new Error(`companies_house_http_${got.status}`);
      return recordFromProfile(got.json);
    },
    async search(query: string): Promise<CompaniesHouseSearchHit[]> {
      const q = query.trim().slice(0, 160);
      if (!q) return [];
      const got = await get(`/search/companies?q=${encodeURIComponent(q)}&items_per_page=5`);
      if (got.status === 404) return [];
      if (got.status !== 200) throw new Error(`companies_house_http_${got.status}`);
      return hitsFromSearch(got.json);
    },
  };
}

/** Returns a live client when the key is set, otherwise null. Never sends a request without a key. */
export function liveCompaniesHouseClient(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: Transport,
): CompaniesHouseClient | null {
  const apiKey = companiesHouseApiKey(env);
  return apiKey ? createCompaniesHouseClient({ apiKey, fetchImpl }) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function formatUkAddress(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const parts = [a.premises, a.address_line_1, a.address_line_2, a.locality, a.region, a.postal_code, a.country]
    .map(text)
    .filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(", ") : null;
}

export function recordFromProfile(json: unknown): CompaniesHouseRecord | null {
  if (!json || typeof json !== "object") return null;
  const body = json as Record<string, unknown>;
  const legalName = text(body.company_name);
  if (!legalName) return null;
  return {
    legalName,
    status: text(body.company_status) ?? "unknown",
    companyType: text(body.type),
    incorporatedOn: text(body.date_of_creation),
    registeredAddress: formatUkAddress(body.registered_office_address),
  };
}

export function hitsFromSearch(json: unknown): CompaniesHouseSearchHit[] {
  const items = json && typeof json === "object" ? (json as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return [];
  const hits: CompaniesHouseSearchHit[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const number = ukCompanyNumber(String(row.company_number ?? ""));
    const legalName = text(row.title);
    if (!number || !legalName) continue;
    hits.push({
      companyNumber: number,
      legalName,
      status: text(row.company_status),
      companyType: text(row.company_type),
      incorporatedOn: text(row.date_of_creation),
      addressSnippet: text(row.address_snippet),
    });
  }
  return hits;
}
