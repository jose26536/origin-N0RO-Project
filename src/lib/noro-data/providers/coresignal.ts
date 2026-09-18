import { redactSecrets, coresignalApiKeyFromEnv } from "../secrets";
import { getCostEngine } from "../cost-engine";
import type {
  DataProvider,
  DataProviderHealth,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string, kind: "FACT" | "ASSUMPTION" = "ASSUMPTION"): MoneyTag {
  return { amountUsd, kind, note };
}

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

const BASE = "https://api.coresignal.com/cdapi/v2";
const ATTRIBUTION =
  "Source: Coresignal. Normalized NORO entities; raw collect payloads are not redistributed.";
/** ASSUMPTION: 10 Coresignal collect credits mapped to $0.01 for margin math. Not an invoice. */
export const CORESIGNAL_COLLECT_USD = 0.01;
export const CORESIGNAL_COLLECT_UNITS = 10;

function actionOf(input: Record<string, unknown>) {
  return String(input.action ?? "search");
}

export function createCoresignalProvider(opts?: {
  fetchImpl?: FetchLike;
  apiKey?: string | null;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const resolveKey = () => (opts?.apiKey !== undefined ? opts.apiKey : coresignalApiKeyFromEnv());
  let requests = 0;
  let errors = 0;
  let healthy: DataProviderHealth = resolveKey() ? "up" : "down";

  async function api(
    method: string,
    path: string,
    body?: Record<string, unknown>,
  ): Promise<{ status: number; json: unknown; creditsRemaining: number | null }> {
    const key = resolveKey();
    if (!key) {
      return { status: 0, json: { error: "unconfigured" }, creditsRemaining: null };
    }
    const res = await fetchImpl(`${BASE}${path}`, {
      method,
      headers: {
        apikey: key,
        accept: "application/json",
        "content-type": "application/json",
        "user-agent": "curl/8.5.0",
      },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(20_000),
    });
    const remaining = Number(res.headers.get("x-credits-remaining"));
    const json = await res.json().catch(() => ({}));
    return {
      status: res.status,
      json,
      creditsRemaining: Number.isFinite(remaining) ? remaining : null,
    };
  }

  return {
    id: "coresignal",
    capabilityId: "companies.search",
    supports(action) {
      return (
        action === "search" ||
        action === "profile" ||
        action === "collect" ||
        action === "companies.search" ||
        action === "companies.profile" ||
        action === "people.search" ||
        action === "people.enrich" ||
        action === "people.collect" ||
        action === "contacts.enrich" ||
        action === "jobs.search"
      );
    },
    estimateCost(input) {
      const action = actionOf(input);
      if (
        action.includes("collect") ||
        action.includes("enrich") ||
        action === "profile" ||
        action === "companies.profile" ||
        action === "people.enrich"
      ) {
        return money(CORESIGNAL_COLLECT_USD, "Collect = 10 Coresignal credits. Customer-funded. ASSUMPTION $0.01.");
      }
      return money(0, "Search/filter is free per Coresignal Base API.", "FACT");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const key = resolveKey();
      if (!key) {
        errors += 1;
        healthy = "down";
        return {
          ok: false,
          code: "provider_unconfigured",
          message: "Coresignal is not configured. Customers use a noro_ key.",
          retryable: false,
        };
      }
      const action = actionOf(input);
      try {
        if (
          action.includes("collect") ||
          action.includes("enrich") ||
          action === "profile" ||
          action === "companies.profile"
        ) {
          const cap = getCostEngine().config.maxPaidUnitsPerRequest;
          const ids = Array.isArray(input.ids) ? input.ids.map(String) : [];
          const id = String(input.id ?? input.companyId ?? input.personId ?? input.domain ?? ids[0] ?? "").trim();
          if (!id) {
            errors += 1;
            return { ok: false, code: "invalid_query", message: "id or domain is required to collect.", retryable: false };
          }
          if (ids.length > cap) {
            errors += 1;
            return {
              ok: false,
              code: "paid_units_capped",
              message: `Refusing bulk collect of ${ids.length} records. Max ${cap} per customer request. NORO does not bulk-purchase provider data.`,
              retryable: false,
            };
          }
          const people = action.includes("people") || action.includes("employee") || action.includes("contact");
          const path = people
            ? `/employee_base/collect/${encodeURIComponent(id)}`
            : `/company_base/collect/${encodeURIComponent(id)}`;
          const { status, json, creditsRemaining } = await api("GET", path);
          if (status === 404) {
            errors += 1;
            return { ok: false, code: "not_found", message: "Coresignal collect returned no record.", retryable: false };
          }
          if (status < 200 || status >= 300 || !json || typeof json !== "object") {
            errors += 1;
            return {
              ok: false,
              code: "upstream_failure",
              message: redactSecrets(String((json as { detail?: unknown; message?: string }).message ?? `coresignal_http_${status}`)),
              retryable: status >= 500,
            };
          }
          const row = json as Record<string, unknown>;
          healthy = "up";
          return {
            ok: true,
            raw: { kind: people ? "coresignal.people.collect" : "coresignal.collect", id: row.id },
            normalized: {
              fields: {
                providerId: raw(row.id ?? id),
                name: raw(row.name ?? row.full_name ?? null),
                fullName: raw(row.full_name ?? row.name ?? null),
                title: raw(row.active_experience_title ?? row.title ?? null),
                email: raw(null),
                phone: raw(null),
                guessed: raw(false),
                website: raw(row.website ?? null),
                domain: raw(domainFromWebsite(String(row.website ?? ""))),
                industry: raw(row.industry ?? null),
                size: raw(row.size ?? null),
                employeesCount: raw(typeof row.employees_count === "number" ? row.employees_count : null),
                country: raw(row.hq_country ?? row.country ?? null),
                description: raw(typeof row.description === "string" ? row.description.slice(0, 500) : null),
                linkedinUrl: raw(row.url ?? null),
                founded: raw(row.founded ?? null),
                source: raw("Coresignal"),
                attribution: raw(ATTRIBUTION),
                creditsRemaining: raw(creditsRemaining),
                note: raw(
                  people
                    ? "Employee collect. Email/phone are only returned when the provider supplies them. NORO never guesses contacts."
                    : "Company collect. Raw payload is not redistributed.",
                ),
              },
            },
            costUsd: CORESIGNAL_COLLECT_USD,
            costKind: "ASSUMPTION",
            quotaUnits: CORESIGNAL_COLLECT_UNITS,
            quotaBucket: people ? "coresignal.people.collect" : "coresignal.collect",
          };
        }

        if (action.includes("people") || action === "people.search") {
          const filter: Record<string, unknown> = {};
          const name = String(input.q ?? input.query ?? input.full_name ?? "").trim();
          if (name) filter.full_name = name;
          const company = String(input.company ?? input.experience_company_name ?? "").trim();
          if (company) filter.experience_company_name = company;
          const country = String(input.country ?? "").trim();
          if (country) filter.country = country;
          const title = String(input.title ?? input.experience_title ?? "").trim();
          if (title) filter.experience_title = title;
          if (Object.keys(filter).length === 0) {
            errors += 1;
            return { ok: false, code: "invalid_query", message: "people search requires q, company, or title.", retryable: false };
          }
          const { status, json } = await api("POST", "/employee_base/search/filter?items_per_page=10", filter);
          if (status !== 200 || !Array.isArray(json)) {
            errors += 1;
            return {
              ok: false,
              code: status === 422 ? "invalid_query" : "upstream_failure",
              message: redactSecrets(JSON.stringify(json).slice(0, 200)),
              retryable: status >= 500,
            };
          }
          const ids = (json as unknown[]).slice(0, 10).map(String);
          return {
            ok: true,
            raw: { kind: "coresignal.people.search", count: ids.length },
            normalized: {
              fields: {
                ids: raw(ids),
                count: raw(ids.length),
                source: raw("Coresignal"),
                attribution: raw(ATTRIBUTION),
                note: raw("Employee IDs only. Collect/enrich is on demand and customer-funded."),
              },
            },
            costUsd: 0,
            costKind: "FACT",
            quotaUnits: 0,
          };
        }

        if (action.includes("job")) {
          const filter: Record<string, unknown> = {};
          const company = String(input.company ?? input.company_name ?? input.q ?? "").trim();
          if (company) filter.company_name = company;
          const { status, json } = await api("POST", "/job_base/search/filter?items_per_page=20", filter);
          if (status !== 200 || !Array.isArray(json)) {
            errors += 1;
            return {
              ok: false,
              code: "upstream_failure",
              message: redactSecrets(String((json as { message?: string }).message ?? `coresignal_http_${status}`)),
              retryable: status >= 500,
            };
          }
          const ids = (json as unknown[]).slice(0, 20).map(String);
          return {
            ok: true,
            raw: { kind: "coresignal.jobs.search", count: ids.length },
            normalized: {
              fields: {
                ids: raw(ids),
                count: raw(ids.length),
                source: raw("Coresignal"),
                attribution: raw(ATTRIBUTION),
              },
            },
            costUsd: 0,
            costKind: "FACT",
            quotaUnits: 0,
          };
        }

        const filter: Record<string, unknown> = {};
        const name = String(input.q ?? input.query ?? input.name ?? "").trim();
        if (name) filter.name = name;
        const website = String(input.domain ?? input.website ?? "").trim();
        if (website) filter.website = website;
        const industry = String(input.industry ?? "").trim();
        if (industry) filter.industry = industry;
        const country = String(input.country ?? "").trim();
        if (country) filter.country = country;
        const min = Number(input.employeeMin ?? input.employees_count_gte);
        const max = Number(input.employeeMax ?? input.employees_count_lte);
        if (Number.isFinite(min) && min > 0) filter.employees_count_gte = Math.floor(min);
        if (Number.isFinite(max) && max > 0) filter.employees_count_lte = Math.floor(max);
        if (Object.keys(filter).length === 0) {
          errors += 1;
          return { ok: false, code: "invalid_query", message: "company search requires q, domain, industry, or country.", retryable: false };
        }
        const { status, json } = await api("POST", "/company_base/search/filter?items_per_page=10", filter);
        if (status !== 200 || !Array.isArray(json)) {
          errors += 1;
          return {
            ok: false,
            code: status === 0 ? "provider_unconfigured" : "upstream_failure",
            message: redactSecrets(String((json as { message?: string; title?: string }).message ?? (json as { title?: string }).title ?? `coresignal_http_${status}`)),
            retryable: status >= 500,
          };
        }
        const ids = (json as unknown[]).slice(0, 10).map(String);
        healthy = "up";
        return {
          ok: true,
          raw: { kind: "coresignal.companies.search", count: ids.length },
          normalized: {
            fields: {
              ids: raw(ids),
              count: raw(ids.length),
              source: raw("Coresignal"),
              attribution: raw(ATTRIBUTION),
              note: raw("Search is free. Collect is customer-funded and capped per request."),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: 0,
        };
      } catch (error) {
        errors += 1;
        healthy = "degraded";
        return {
          ok: false,
          code: "upstream_failure",
          message: redactSecrets(error instanceof Error ? error.message : "coresignal_failed"),
          retryable: true,
        };
      }
    },
    normalize(rawPayload): NormalizedRecord {
      return { fields: { raw: raw(rawPayload) } };
    },
    async health() {
      return resolveKey() ? healthy : "down";
    },
    usage() {
      return { requests, errors };
    },
  };
}

function domainFromWebsite(value: string): string | null {
  if (!value) return null;
  try {
    const url = value.includes("://") ? new URL(value) : new URL(`https://${value}`);
    return url.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]?.toLowerCase() ?? null;
  }
}
