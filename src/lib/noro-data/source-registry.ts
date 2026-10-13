import { apolloCredentialPresent, coresignalCredentialPresent, youtubeCredentialPresent } from "./secrets";
import { SOURCE_LICENSES, type RedistributionPolicy, type StoragePolicy } from "./licensing";
import { CAPABILITIES } from "./catalog";
import type { EvidenceKind } from "./types";

export type SourceAvailability =
  | "GREEN"
  | "YELLOW"
  | "BYOK_ONLY"
  | "PAID_PROVIDER"
  | "LEGAL_REVIEW"
  | "CREDENTIAL_BLOCKED"
  | "DISABLED";

export type AuthMode = "none" | "noro_owned_key" | "oauth" | "byok" | "contract";

export type CommercialUseStatus =
  | "cleared"
  | "cleared_with_conditions"
  | "not_cleared"
  | "deferred";

export type SourceLaunchStatus =
  | "LIVE"
  | "FREE"
  | "PAID"
  | "BYOK_ONLY"
  | "PERMISSION_REQUIRED"
  | "LEGAL_REVIEW"
  | "CREDENTIAL_BLOCKED"
  | "DEFERRED"
  | "DISABLED";

export type SourceRegistryRow = {
  source: string;
  endpoint: string;
  path: string;
  availability: SourceAvailability;
  status: SourceLaunchStatus;
  authMode: AuthMode;
  credentialStatus: "present" | "missing" | "not_required" | "not_applicable";
  credentialAvailable: boolean;
  estimatedProviderCost: { amountUsd: number; kind: EvidenceKind; note: string };
  providerCostModel: string;
  rateLimit: string;
  cacheTTL: number;
  cachePolicy: string;
  freshnessSLA: number;
  refreshInterval: number;
  storagePolicy: StoragePolicy;
  redistributionPolicy: RedistributionPolicy;
  attributionRequirement: string | null;
  historicalTrackingAllowed: boolean;
  commercialUseStatus: CommercialUseStatus;
  customerBYOKSupported: boolean;
  normalizerVersion: string;
  notes: string;
};

const NORMALIZER = "noro-data-norm/2026-09-16";

function licenseRow(providerId: string) {
  return SOURCE_LICENSES[providerId] ?? SOURCE_LICENSES["frankfurter-ecb"]!;
}

export function buildSourceRegistry(env: NodeJS.ProcessEnv = process.env): SourceRegistryRow[] {
  const youtubeKey = youtubeCredentialPresent(env);
  const ipinfo = Boolean(env.IPINFO_LITE_TOKEN?.trim());
  const apolloKey = apolloCredentialPresent(env);
  const coresignalKey = coresignalCredentialPresent(env);
  const metaApp = Boolean(
    env.META_APP_ID?.trim() || env.FACEBOOK_APP_ID?.trim() || env.INSTAGRAM_APP_ID?.trim(),
  );

  const cap = (id: string) => CAPABILITIES.find((c) => c.id === id);

  type DraftRow = Omit<
    SourceRegistryRow,
    | "status"
    | "credentialAvailable"
    | "historicalTrackingAllowed"
    | "refreshInterval"
    | "providerCostModel"
    | "cachePolicy"
  >;

  const rows: DraftRow[] = [
    {
      source: "frankfurter-ecb",
      endpoint: "fx.latest",
      path: "/api/v1/noro-data/fx/latest",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00001, kind: "ASSUMPTION", note: "Free ECB feed; infra only" },
      rateLimit: "60/min",
      cacheTTL: cap("fx.latest")?.cacheTtlSeconds ?? 3600,
      freshnessSLA: cap("fx.latest")?.freshnessSlaSeconds ?? 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: licenseRow("frankfurter-ecb").attributionRequirement,
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. Unmodified ECB reference rates.",
    },
    {
      source: "frankfurter-ecb",
      endpoint: "fx.convert",
      path: "/api/v1/noro-data/fx/convert",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "Derived from stored FX table" },
      rateLimit: "60/min",
      cacheTTL: 3600,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: licenseRow("frankfurter-ecb").attributionRequirement,
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. DERIVED from stored rates.",
    },
    {
      source: "noro-fetch",
      endpoint: "web.extract",
      path: "/api/v1/noro-data/web/extract",
      availability: "YELLOW",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.0004, kind: "ASSUMPTION", note: "NORO egress/CPU" },
      rateLimit: "20/min",
      cacheTTL: 300,
      freshnessSLA: 300,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("noro-fetch").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. Customer-directed fetch. Not a page corpus.",
    },
    {
      source: "noro-fetch",
      endpoint: "web.metadata",
      path: "/api/v1/noro-data/web/metadata",
      availability: "YELLOW",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.0002, kind: "ASSUMPTION", note: "NORO egress/CPU" },
      rateLimit: "30/min",
      cacheTTL: 300,
      freshnessSLA: 300,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("noro-fetch").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE.",
    },
    {
      source: "wikidata",
      endpoint: "entity.profile",
      path: "/api/v1/noro-data/entity/profile",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "Wikidata CC0" },
      rateLimit: "60/min",
      cacheTTL: 86400,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Wikidata, CC0.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE.",
    },
    {
      source: "world-bank",
      endpoint: "market.indicator",
      path: "/api/v1/noro-data/market/indicator",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "World Bank CC BY 4.0" },
      rateLimit: "60/min",
      cacheTTL: 86400,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Source: World Bank Open Data. CC BY 4.0.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE.",
    },
    {
      source: "youtube",
      endpoint: "youtube.search",
      path: "/api/v1/noro-data/youtube/search",
      availability: youtubeKey ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: youtubeKey ? "present" : "missing",
      estimatedProviderCost: {
        amountUsd: 0,
        kind: "FACT",
        note: "YouTube Data API v3 free daily quota. Search bucket 100/day.",
      },
      rateLimit: "20/min; 100 search.list/day upstream",
      cacheTTL: 900,
      freshnessSLA: 900,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: "Data from YouTube. https://www.youtube.com",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: youtubeKey
        ? "TTL cache ≤30 days. Not a YouTube substitute."
        : "NORO-owned YOUTUBE_API_KEY missing. Customers do not supply a Google key.",
    },
    {
      source: "youtube",
      endpoint: "youtube.video",
      path: "/api/v1/noro-data/youtube/video",
      availability: youtubeKey ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: youtubeKey ? "present" : "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "1 videos.list unit" },
      rateLimit: "30/min",
      cacheTTL: 3600,
      freshnessSLA: 3600,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: "Data from YouTube. https://www.youtube.com",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "Public metadata only.",
    },
    {
      source: "youtube",
      endpoint: "youtube.channel",
      path: "/api/v1/noro-data/youtube/channel",
      availability: youtubeKey ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: youtubeKey ? "present" : "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "1 channels.list unit" },
      rateLimit: "30/min",
      cacheTTL: 21600,
      freshnessSLA: 21600,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: "Data from YouTube. https://www.youtube.com",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "Statistics TTL ≤30 days.",
    },
    {
      source: "ipinfo-lite",
      endpoint: "geo.lookup",
      path: "/api/v1/noro-data/geo/lookup",
      availability: ipinfo ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: ipinfo ? "present" : "missing",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "Lite API free; paid fields not cleared" },
      rateLimit: "60/min",
      cacheTTL: 86400,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "IP address data is powered by IPinfo. CC BY-SA 4.0.",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "Capability remains deferred until IPINFO_LITE_TOKEN is set.",
    },
    {
      source: "meta_facebook",
      endpoint: "social.facebook",
      path: "/api/v1/noro-data/social/facebook",
      availability: metaApp ? "LEGAL_REVIEW" : "CREDENTIAL_BLOCKED",
      authMode: "oauth",
      credentialStatus: metaApp ? "present" : "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Not acquired" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "not_cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: metaApp ? "App ID present; no verified user/Page permissions or product adapter. APP_REVIEW_REQUIRED for applicable access." : "No Meta app ID configured; user/Page permissions and adapter also required.",
    },
    {
      source: "meta_instagram",
      endpoint: "social.instagram",
      path: "/api/v1/noro-data/social/instagram",
      availability: "CREDENTIAL_BLOCKED",
      authMode: "oauth",
      credentialStatus: "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Not acquired" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "not_cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "PERMISSION_REQUIRED + APP_REVIEW_REQUIRED. No Instagram Graph credentials.",
    },
    {
      source: "meta_threads",
      endpoint: "social.threads",
      path: "/api/v1/noro-data/social/threads",
      availability: "CREDENTIAL_BLOCKED",
      authMode: "oauth",
      credentialStatus: "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Not acquired" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "not_cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "CREDENTIAL_BLOCKED. Threads API not configured.",
    },
    {
      source: "tiktok",
      endpoint: "social.tiktok",
      path: "/api/v1/noro-data/social/tiktok",
      availability: "DISABLED",
      authMode: "oauth",
      credentialStatus: "not_applicable",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Deferred" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "deferred",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "DEFERRED_PROVIDER_VERIFICATION.",
    },
    {
      source: "x",
      endpoint: "social.x",
      path: "/api/v1/noro-data/social/x",
      availability: "PAID_PROVIDER",
      authMode: "noro_owned_key",
      credentialStatus: "missing",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Paid X API; not configured" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "deferred",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "DEFERRED_PAID_PROVIDER. No commercially viable X credentials on this host.",
    },
    {
      source: "reddit",
      endpoint: "social.reddit",
      path: "/api/v1/noro-data/social/reddit",
      availability: "DISABLED",
      authMode: "oauth",
      credentialStatus: "not_applicable",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Deferred this launch" },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "deferred",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "DEFERRED. Does not block YouTube/web/FX.",
    },
    {
      source: "noro-store",
      endpoint: "search.multi",
      path: "/api/v1/search",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "Composes cleared sources" },
      rateLimit: "30/min",
      cacheTTL: 30,
      freshnessSLA: 300,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. AUTO never includes reddit/meta/x/tiktok. YouTube only when NORO key is present.",
    },
    {
      source: "noro-store",
      endpoint: "content.search",
      path: "/api/v1/content/search",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00001, kind: "ASSUMPTION", note: "Store read" },
      rateLimit: "60/min",
      cacheTTL: 30,
      freshnessSLA: 300,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE store search. YouTube acquire only when requested and configured.",
    },
    {
      source: "noro-intelligence",
      endpoint: "intel.trends",
      path: "/api/v1/noro-data/trends",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "Derived from stored ECB/World Bank observations" },
      rateLimit: "30/min",
      cacheTTL: 300,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Per constituent source (ECB statistics / World Bank).",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. Deterministic rankings. No fabricated scores. Historical corpus is ECB + World Bank only.",
    },
    {
      source: "noro-intelligence",
      endpoint: "intel.search",
      path: "/api/v1/noro-data/search",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "Store-first; upstream only on miss for cleared sources" },
      rateLimit: "30/min",
      cacheTTL: 30,
      freshnessSLA: 300,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. STORE_HIT / REFRESH / UPSTREAM / DERIVED distinguished.",
    },
    {
      source: "noro-intelligence",
      endpoint: "intel.watchlists",
      path: "/api/v1/noro-data/watchlists",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0.00002, kind: "ASSUMPTION", note: "Coalesced refresh; one acquisition serves many watchers" },
      rateLimit: "30/min",
      cacheTTL: 300,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. Demand is coalesced; customers never receive provider credentials.",
    },
    {
      source: "coresignal",
      endpoint: "companies.search",
      path: "/api/v1/noro-data/companies/search",
      availability: coresignalKey ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: coresignalKey ? "present" : "missing",
      estimatedProviderCost: {
        amountUsd: 0,
        kind: "FACT",
        note: "Search/filter is free. Collect is customer-funded trial credits, never a NORO bulk buy.",
      },
      rateLimit: "20/min; max 3 collects per customer request",
      cacheTTL: cap("companies.search")?.cacheTtlSeconds ?? 86400,
      freshnessSLA: cap("companies.search")?.freshnessSlaSeconds ?? 86400,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("coresignal").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: coresignalKey
        ? "LIVE discovery. Collect only on companies.profile, reserved from the caller's prepaid NORO balance. No pre-enrichment."
        : "CORESIGNAL_API_KEY missing. Customers still authenticate with noro_ keys only.",
    },
    {
      source: "coresignal",
      endpoint: "companies.profile",
      path: "/api/v1/noro-data/companies/profile",
      availability: coresignalKey ? "PAID_PROVIDER" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: coresignalKey ? "present" : "missing",
      estimatedProviderCost: {
        amountUsd: 0.01,
        kind: "ASSUMPTION",
        note: "Collect 10 Coresignal credits ≈ $0.01. Customer-funded. NORO subsidy $0.",
      },
      rateLimit: "30/min; max 3 paid units per request",
      cacheTTL: cap("companies.profile")?.cacheTtlSeconds ?? 86400,
      freshnessSLA: 86400,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("coresignal").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "PAID_UPSTREAM_CUSTOMER_FUNDED. Insufficient NORO credits ⇒ 402, provider is not called.",
    },
    {
      source: "apollo",
      endpoint: "companies.search",
      path: "/api/v1/noro-data/companies/search",
      availability: apolloKey ? "YELLOW" : "CREDENTIAL_BLOCKED",
      authMode: "noro_owned_key",
      credentialStatus: apolloKey ? "present" : "missing",
      estimatedProviderCost: {
        amountUsd: 0.002,
        kind: "ASSUMPTION",
        note: "Discovery 1 Apollo credit/page when the plan includes the endpoint. Free-plan search is PLAN_BLOCKED.",
      },
      rateLimit: "20/min",
      cacheTTL: 86400,
      freshnessSLA: 86400,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("apollo").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: apolloKey
        ? "NORO-owned Apollo key. Confirmed 2026-09-18: mixed search and enrich are PLAN_BLOCKED on the Free plan. Fail closed. No fabricated contacts."
        : "APOLLO_API_KEY missing. Not acquired.",
    },
    {
      source: "noro-store",
      endpoint: "leads.search",
      path: "/api/v1/noro-data/leads/search",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "Join over stored companies/people. Provider COGS $0." },
      rateLimit: "20/min",
      cacheTTL: 86400,
      freshnessSLA: 86400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. STORE_HIT / DERIVED. Enrichment is on-demand and customer-funded.",
    },
    {
      source: "noro-intelligence",
      endpoint: "intel.ask",
      path: "/api/v1/noro-data/ask",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "Store-first Ask NORO. No provider call." },
      rateLimit: "20/min",
      cacheTTL: 30,
      freshnessSLA: 300,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: "Per constituent source.",
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE. Natural-language plan over stored canonical companies. Never invents rows.",
    },
    {
      source: "sec-edgar",
      endpoint: "owned.companies",
      path: "/api/v1/noro-data/companies/search",
      availability: "GREEN",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "Official public HTTP. NORO egress only." },
      rateLimit: "10/s fair-access; User-Agent required",
      cacheTTL: 86_400,
      freshnessSLA: 86_400,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: licenseRow("sec-edgar").attributionRequirement,
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE owned backbone. Public issuers from company_tickers.json. Not a private-company universe.",
    },
    {
      source: "openalex",
      endpoint: "owned.institutions",
      path: "/api/v1/noro-data/companies/search",
      availability: "GREEN",
      authMode: "noro_owned_key",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "FACT", note: "OpenAlex CC0. NORO egress only." },
      rateLimit: "polite pool via mailto/api_key",
      cacheTTL: 604_800,
      freshnessSLA: 604_800,
      storagePolicy: "reusable_attributed",
      redistributionPolicy: "permitted",
      attributionRequirement: licenseRow("openalex").attributionRequirement,
      commercialUseStatus: "cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "LIVE owned backbone. Research organizations/institutions. Attribution requested (CC0).",
    },
    {
      source: "common-crawl",
      endpoint: "owned.cdx",
      path: "/api/v1/noro-data/web/metadata",
      availability: "YELLOW",
      authMode: "none",
      credentialStatus: "not_required",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "CDX index HTTP. No WARC dump." },
      rateLimit: "polite; known domains only",
      cacheTTL: 604_800,
      freshnessSLA: 604_800,
      storagePolicy: "ttl_cache_noro_owned",
      redistributionPolicy: "forbidden",
      attributionRequirement: licenseRow("common-crawl").attributionRequirement,
      commercialUseStatus: "cleared_with_conditions",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "YELLOW. CDX metadata for domains already in the graph. Page bodies are not stored as a corpus.",
    },
    {
      source: "opencorporates",
      endpoint: "owned.opencorporates",
      path: "/api/v1/noro-data/companies/search",
      availability: "DISABLED",
      authMode: "contract",
      credentialStatus: "not_applicable",
      estimatedProviderCost: { amountUsd: 0, kind: "ASSUMPTION", note: "Unknown until licence." },
      rateLimit: "n/a",
      cacheTTL: 0,
      freshnessSLA: 0,
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
      attributionRequirement: null,
      commercialUseStatus: "not_cleared",
      customerBYOKSupported: false,
      normalizerVersion: NORMALIZER,
      notes: "RED. Adapter exists. Bulk commercial ingestion stays disabled until licensing is confirmed.",
    },
  ];

  return rows.map(enrichRegistryRow);
}

const HISTORICAL_SOURCES = new Set(["frankfurter-ecb", "world-bank", "sec-edgar", "openalex"]);

function launchStatus(
  row: Omit<
    SourceRegistryRow,
    | "status"
    | "credentialAvailable"
    | "historicalTrackingAllowed"
    | "refreshInterval"
    | "providerCostModel"
    | "cachePolicy"
  >,
): SourceLaunchStatus {
  if (row.availability === "GREEN") return "LIVE";
  if (row.availability === "YELLOW" && row.credentialStatus !== "missing") return "LIVE";
  if (row.availability === "YELLOW" && row.credentialStatus === "missing") return "CREDENTIAL_BLOCKED";
  if (row.availability === "CREDENTIAL_BLOCKED") return "CREDENTIAL_BLOCKED";
  if (row.availability === "LEGAL_REVIEW") return "LEGAL_REVIEW";
  if (row.availability === "PAID_PROVIDER") return row.credentialStatus === "present" ? "PAID" : "CREDENTIAL_BLOCKED";
  if (row.availability === "BYOK_ONLY") return "BYOK_ONLY";
  if (row.availability === "DISABLED") return "DEFERRED";
  return "DEFERRED";
}

function enrichRegistryRow(
  row: Omit<
    SourceRegistryRow,
    | "status"
    | "credentialAvailable"
    | "historicalTrackingAllowed"
    | "refreshInterval"
    | "providerCostModel"
    | "cachePolicy"
  >,
): SourceRegistryRow {
  return {
    ...row,
    status: launchStatus(row),
    credentialAvailable: row.credentialStatus === "present" || row.credentialStatus === "not_required",
    historicalTrackingAllowed: HISTORICAL_SOURCES.has(row.source),
    refreshInterval: row.cacheTTL,
    providerCostModel: row.estimatedProviderCost.note,
    cachePolicy: row.storagePolicy,
  };
}

export function liveSources(env?: NodeJS.ProcessEnv) {
  return buildSourceRegistry(env).filter((r) => r.availability === "GREEN" || (r.availability === "YELLOW" && r.credentialStatus !== "missing"));
}

export function deferredSources(env?: NodeJS.ProcessEnv) {
  return buildSourceRegistry(env).filter((r) => r.commercialUseStatus === "deferred" || r.availability === "DISABLED");
}

export type MetaCapabilityStatus =
  | "LIVE"
  | "PERMISSION_REQUIRED"
  | "APP_REVIEW_REQUIRED"
  | "CREDENTIAL_BLOCKED"
  | "LEGAL_REVIEW";

export function metaStatus(env: NodeJS.ProcessEnv = process.env): {
  facebook: MetaCapabilityStatus;
  instagram: MetaCapabilityStatus;
  threads: MetaCapabilityStatus;
  detail: string;
} {
  const appPresent = Boolean((env.META_APP_ID || env.FACEBOOK_APP_ID)?.trim() && (env.META_APP_SECRET || env.FACEBOOK_APP_SECRET)?.trim());
  return {
    facebook: appPresent ? "PERMISSION_REQUIRED" : "CREDENTIAL_BLOCKED",
    instagram: "CREDENTIAL_BLOCKED",
    threads: "CREDENTIAL_BLOCKED",
    detail: appPresent
      ? "Meta app ID/secret present; validity and user/Page permissions unverified. No Facebook/Instagram/Threads product adapter is registered."
      : "Meta app ID/secret missing in this environment. No verified user/Page permissions or Facebook/Instagram/Threads product adapter.",
  };
}
