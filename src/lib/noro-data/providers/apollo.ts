import { redactSecrets, apolloApiKeyFromEnv } from "../secrets";
import type {
  DataProvider,
  DataProviderHealth,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string): MoneyTag {
  return { amountUsd, kind: "ASSUMPTION", note };
}

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

const BASE = "https://api.apollo.io/api/v1";
const ATTRIBUTION = "Source: Apollo.io. Discovery results; not an Apollo database dump.";

function actionOf(input: Record<string, unknown>) {
  return String(input.action ?? "search");
}

export function createApolloProvider(opts?: {
  fetchImpl?: FetchLike;
  apiKey?: string | null;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const resolveKey = () => (opts?.apiKey !== undefined ? opts.apiKey : apolloApiKeyFromEnv());
  let requests = 0;
  let errors = 0;
  let healthy: DataProviderHealth = resolveKey() ? "up" : "down";

  return {
    id: "apollo",
    capabilityId: "companies.search",
    supports(action) {
      return (
        action === "search" ||
        action === "profile" ||
        action === "companies.search" ||
        action === "people.search" ||
        action === "health"
      );
    },
    estimateCost(input) {
      const action = actionOf(input);
      if (action.includes("enrich") || action.includes("match") || action === "profile") {
        return money(0.01, "Apollo enrich/match. Customer-funded. ASSUMPTION USD equivalent.");
      }
      return money(0.002, "Apollo search 1 credit/page when the plan includes the endpoint.");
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
          message: "Apollo is not configured. Customers use a noro_ key; they never supply an Apollo key.",
          retryable: false,
        };
      }
      const action = actionOf(input);
      try {
        if (action === "health") {
          const res = await fetchImpl(`${BASE}/auth/health`, {
            headers: { "x-api-key": key, accept: "application/json", "user-agent": "NORO-Data/1.0" },
            signal: AbortSignal.timeout(8_000),
          });
          const json = (await res.json().catch(() => ({}))) as { healthy?: boolean; is_logged_in?: boolean };
          healthy = res.ok && json.healthy ? "up" : "degraded";
          return {
            ok: true,
            raw: { healthy: json.healthy === true, loggedIn: json.is_logged_in === true },
            normalized: {
              fields: {
                healthy: raw(json.healthy === true),
                loggedIn: raw(json.is_logged_in === true),
                source: raw("Apollo.io"),
              },
            },
            costUsd: 0,
            costKind: "FACT",
            quotaUnits: 0,
          };
        }

        const people = action.includes("people");
        const path = people ? "/mixed_people/search" : "/mixed_companies/search";
        const params = new URLSearchParams();
        params.set("page", "1");
        params.set("per_page", String(Math.min(5, Number(input.per_page ?? input.limit ?? 5) || 5)));
        if (people) {
          const q = String(input.q ?? input.query ?? input.full_name ?? "").trim();
          if (q) params.set("q_keywords", q);
        } else {
          const q = String(input.q ?? input.query ?? input.name ?? "").trim();
          if (q) params.set("q_organization_name", q);
          const domain = String(input.domain ?? "").trim();
          if (domain) params.append("q_organization_domains_list[]", domain.replace(/^www\./, ""));
          const loc = String(input.country ?? input.location ?? "").trim();
          if (loc) params.append("organization_locations[]", loc);
          const range = String(input.employeeRange ?? "").trim();
          if (range) params.append("organization_num_employees_ranges[]", range);
        }
        const res = await fetchImpl(`${BASE}${path}?${params.toString()}`, {
          method: "POST",
          headers: {
            "x-api-key": key,
            accept: "application/json",
            "content-type": "application/json",
            "cache-control": "no-cache",
            "user-agent": "NORO-Data/1.0 (https://n0ro.com/data)",
          },
          body: "{}",
          signal: AbortSignal.timeout(15_000),
        });
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.status === 403) {
          errors += 1;
          const err = redactSecrets(String(json.error ?? json.message ?? "API_INACCESSIBLE"));
          return {
            ok: false,
            code: "plan_blocked",
            message: `Apollo discovery is not included in this account's plan. ${err}`.slice(0, 280),
            retryable: false,
            quotaUnits: 0,
          };
        }
        if (!res.ok) {
          errors += 1;
          return {
            ok: false,
            code: res.status === 401 ? "invalid_credential" : "upstream_failure",
            message: redactSecrets(String(json.error ?? `apollo_http_${res.status}`)),
            retryable: res.status >= 500,
          };
        }
        const orgs = (json.organizations ?? json.accounts ?? json.people ?? json.contacts ?? []) as Array<
          Record<string, unknown>
        >;
        return {
          ok: true,
          raw: { kind: "apollo", count: orgs.length },
          normalized: {
            fields: {
              results: raw(
                orgs.slice(0, 5).map((row) => ({
                  providerId: String(row.id ?? ""),
                  name: String(row.name ?? row.title ?? ""),
                  domain: String(row.primary_domain ?? row.website_url ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
                  industry: row.industry ?? null,
                  employees: row.estimated_num_employees ?? null,
                  country: row.country ?? null,
                  city: row.city ?? null,
                  linkedinUrl: row.linkedin_url ?? null,
                  title: row.title ?? null,
                  organization: row.organization_name ?? row.organization ?? null,
                })),
              ),
              pagination: raw(json.pagination ?? null),
              source: raw("Apollo.io"),
              attribution: raw(ATTRIBUTION),
              availability: raw("REAL"),
            },
          },
          costUsd: 0.002,
          costKind: "ASSUMPTION",
          quotaUnits: 1,
          quotaBucket: people ? "apollo.people.search" : "apollo.companies.search",
        };
      } catch (error) {
        errors += 1;
        healthy = "degraded";
        return {
          ok: false,
          code: "upstream_failure",
          message: redactSecrets(error instanceof Error ? error.message : "apollo_failed"),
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
