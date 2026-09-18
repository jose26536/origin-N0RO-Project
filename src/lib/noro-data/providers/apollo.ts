import { redactSecrets, apolloApiKeyFromEnv } from "../secrets";
import { classifyProviderOutcome, type ProviderOutcomeClass } from "../cost-engine";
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

type PlanStatus = "unknown" | "available" | "plan_blocked";

const g = globalThis as unknown as {
  __noroApolloPlan?: { search: PlanStatus; enrich: PlanStatus; probedAt: number };
};

function planCache() {
  if (!g.__noroApolloPlan) g.__noroApolloPlan = { search: "unknown", enrich: "unknown", probedAt: 0 };
  return g.__noroApolloPlan;
}

export function resetApolloPlanCache() {
  g.__noroApolloPlan = { search: "unknown", enrich: "unknown", probedAt: 0 };
}

export function apolloPlanSnapshot() {
  return { ...planCache() };
}

function actionOf(input: Record<string, unknown>) {
  return String(input.action ?? "search");
}

function limited(message: string): Extract<ProviderFetchResult, { ok: false }> {
  return {
    ok: false,
    code: "plan_blocked",
    message: redactSecrets(message).slice(0, 280),
    retryable: false,
    quotaUnits: 0,
  };
}

function mapOrg(row: Record<string, unknown>) {
  return {
    providerId: String(row.id ?? ""),
    name: String(row.name ?? row.title ?? ""),
    domain: String(row.primary_domain ?? row.website_url ?? "")
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, ""),
    industry: row.industry ?? null,
    employees: row.estimated_num_employees ?? null,
    country: row.country ?? null,
    city: row.city ?? null,
    linkedinUrl: row.linkedin_url ?? null,
    title: row.title ?? null,
    organization: row.organization_name ?? row.organization ?? null,
    email: typeof row.email === "string" ? row.email : null,
    phone: typeof row.phone_number === "string" ? row.phone_number : typeof row.sanitized_phone === "string" ? row.sanitized_phone : null,
  };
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
        action === "companies.enrich" ||
        action === "people.search" ||
        action === "people.enrich" ||
        action === "people.match" ||
        action === "contacts.enrich" ||
        action === "health" ||
        action.includes("enrich") ||
        action.includes("match")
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
      const plan = planCache();
      const wantsEnrich = action.includes("enrich") || action.includes("match") || action === "profile";
      if (!wantsEnrich && plan.search === "plan_blocked") {
        return limited("Apollo discovery is not included in this account's plan. Cached PLAN_BLOCKED. Provider was not re-called.");
      }
      if (wantsEnrich && plan.enrich === "plan_blocked") {
        return limited("Apollo enrich/match is not included in this account's plan. Cached PLAN_BLOCKED. Provider was not re-called.");
      }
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
                outcome: raw("FREE_SOURCE" satisfies ProviderOutcomeClass),
              },
            },
            costUsd: 0,
            costKind: "FACT",
            quotaUnits: 0,
          };
        }

        let path = "/mixed_companies/search";
        const params = new URLSearchParams();
        params.set("page", "1");
        params.set("per_page", String(Math.min(5, Number(input.per_page ?? input.limit ?? 5) || 5)));
        let method: "GET" | "POST" = "POST";
        const body: Record<string, unknown> = {};

        if (action === "companies.enrich" || (action === "profile" && (input.domain || input.organization_name))) {
          path = "/organizations/enrich";
          method = "GET";
          if (input.domain) params.set("domain", String(input.domain).replace(/^www\./, ""));
          if (input.name || input.organization_name) params.set("name", String(input.name ?? input.organization_name));
        } else if (action === "people.enrich" || action === "people.match" || action === "contacts.enrich") {
          path = action === "people.enrich" ? "/people/enrich" : "/people/match";
          if (input.email) body.email = String(input.email);
          if (input.first_name) body.first_name = String(input.first_name);
          if (input.last_name) body.last_name = String(input.last_name);
          if (input.domain) body.organization_domain = String(input.domain);
          if (input.name || input.full_name) {
            const parts = String(input.name ?? input.full_name).trim().split(/\s+/);
            body.first_name = body.first_name ?? parts[0];
            body.last_name = body.last_name ?? parts.slice(1).join(" ");
          }
        } else if (action.includes("people")) {
          path = "/mixed_people/search";
          const q = String(input.q ?? input.query ?? input.full_name ?? "").trim();
          if (q) params.set("q_keywords", q);
          const title = String(input.title ?? "").trim();
          if (title) params.append("person_titles[]", title);
        } else {
          const q = String(input.q ?? input.query ?? input.name ?? "").trim();
          if (q) params.set("q_organization_name", q);
          const domain = String(input.domain ?? "").trim();
          if (domain) params.append("q_organization_domains_list[]", domain.replace(/^www\./, ""));
          const loc = String(input.country ?? input.location ?? "").trim();
          if (loc) params.append("organization_locations[]", loc);
        }

        const url = method === "GET" ? `${BASE}${path}?${params.toString()}` : `${BASE}${path}?${params.toString()}`;
        const res = await fetchImpl(url, {
          method,
          headers: {
            "x-api-key": key,
            accept: "application/json",
            "content-type": "application/json",
            "cache-control": "no-cache",
            "user-agent": "NORO-Data/1.0 (https://n0ro.com/data)",
          },
          body: method === "GET" ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(15_000),
        });
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.status === 403) {
          errors += 1;
          if (wantsEnrich) plan.enrich = "plan_blocked";
          else plan.search = "plan_blocked";
          plan.probedAt = Date.now();
          const err = redactSecrets(String(json.error ?? json.message ?? "API_INACCESSIBLE"));
          return limited(`Apollo ${wantsEnrich ? "enrichment" : "discovery"} is not included in this account's plan. ${err}`);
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
        if (wantsEnrich) plan.enrich = "available";
        else plan.search = "available";
        const org = (json.organization ?? json.person ?? json.contact) as Record<string, unknown> | undefined;
        const orgs = (json.organizations ?? json.accounts ?? json.people ?? json.contacts ?? (org ? [org] : [])) as Array<
          Record<string, unknown>
        >;
        const mapped = orgs.slice(0, 5).map(mapOrg);
        const empty = mapped.length === 0;
        const outcome = classifyProviderOutcome({
          storeFresh: false,
          ok: true,
          empty,
          paid: wantsEnrich || mapped.length > 0,
        });
        return {
          ok: true,
          raw: { kind: "apollo", count: mapped.length },
          normalized: {
            fields: {
              results: raw(mapped),
              people: raw(action.includes("people") || action.includes("contact") ? mapped : []),
              name: raw(mapped[0]?.name ?? null),
              email: raw(mapped[0]?.email ?? null),
              phone: raw(mapped[0]?.phone ?? null),
              pagination: raw(json.pagination ?? null),
              source: raw("Apollo.io"),
              attribution: raw(ATTRIBUTION),
              availability: raw(empty ? "EMPTY_HONEST" : "REAL"),
              outcome: raw(outcome),
              guessed: raw(false),
            },
          },
          costUsd: wantsEnrich ? 0.01 : 0.002,
          costKind: "ASSUMPTION",
          quotaUnits: 1,
          quotaBucket: wantsEnrich ? "apollo.enrich" : action.includes("people") ? "apollo.people.search" : "apollo.companies.search",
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
