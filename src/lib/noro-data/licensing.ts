/**
 * Source policy for the NORO Data Store.
 * Agent review is not a lawyer sign-off. Unverified sources must not be
 * persisted for cross-customer redistribution.
 */
export type StoragePolicy =
  | "reusable_attributed"
  | "ttl_cache_noro_owned"
  | "do_not_store";

export type RedistributionPolicy = "permitted" | "forbidden" | "unverified";

export type SourceLicense = {
  source: string;
  acquisitionMethod: string;
  storagePermitted: boolean;
  redistributionPermitted: boolean;
  cachingPermitted: boolean;
  permittedTtlSeconds: number;
  derivativeNormalizedPermitted: boolean;
  customerFacingResalePermitted: boolean;
  attributionRequirement: string | null;
  deletionRequirement: string | null;
  refreshPolicy: string;
  costModel: string;
  classification: "GREEN" | "YELLOW" | "RED" | "BLOCKED";
  legal: "CLEARED" | "CLEARED WITH CONDITIONS" | "LEGAL_TERMS_UNVERIFIED" | "NOT CLEARED";
  storagePolicy: StoragePolicy;
  redistributionPolicy: RedistributionPolicy;
  /** Results may be cached only in the buying account's own state, within permittedTtlSeconds, never shared. */
  accountScopedOnly?: boolean;
  /** N0RO's own maximum retention for contact data from this source. A policy ceiling, not a vendor grant. */
  retentionMaxSeconds?: number;
};

/** Effective cache period: the shorter of the vendor's permitted period (when stated) and N0RO's own ceiling. */
export function contactRetentionSeconds(l: SourceLicense): number {
  const caps = [l.permittedTtlSeconds, l.retentionMaxSeconds ?? 0].filter(n => Number.isFinite(n) && n > 0);
  return caps.length ? Math.min(...caps) : 0;
}

export const SOURCE_LICENSES: Record<string, SourceLicense> = {
  "frankfurter-ecb": {
    source: "Frankfurter host + ECB statistics",
    acquisitionMethod: "Official HTTP JSON (api.frankfurter.dev, providers=ECB)",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: 'Source: ECB statistics.',
    deletionRequirement: null,
    refreshPolicy: "Re-fetch when TTL (1h serving / 24h SLA) expires. Unmodified rates only.",
    costModel: "Upstream $0. NORO infra ASSUMPTION $0.00001/uncached fetch.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  "noro-fetch": {
    source: "NORO-owned customer-directed fetch of a caller-supplied public URL",
    acquisitionMethod: "HTTP GET by NORO with SSRF controls",
    storagePermitted: true,
    redistributionPermitted: false,
    cachingPermitted: true,
    permittedTtlSeconds: 300,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: false,
    attributionRequirement: "Target URL as source. We sell a fetch service, not the page corpus.",
    deletionRequirement: "Expire at TTL. Do not build a resale corpus.",
    refreshPolicy: "Technical TTL cache 300s of NORO-owned fetch. Not a licensed dataset.",
    costModel: "NORO egress/CPU ASSUMPTION $0.0002–$0.0004/fetch.",
    classification: "YELLOW",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
  },
  "ipinfo-lite": {
    source: "IPinfo Lite",
    acquisitionMethod: "Official Lite API (token required)",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "IP address data is powered by IPinfo. CC BY-SA 4.0.",
    deletionRequirement: null,
    refreshPolicy: "24h TTL. Lite only — paid IPinfo fields are NOT CLEARED.",
    costModel: "Lite API free; NORO egress ASSUMPTION $0.00002.",
    classification: "BLOCKED",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  reddit: {
    source: "Reddit",
    acquisitionMethod: "Official API (OAuth) — not configured",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: null,
    deletionRequirement: null,
    refreshPolicy: "Do not acquire.",
    costModel: "Unknown until contract.",
    classification: "BLOCKED",
    legal: "LEGAL_TERMS_UNVERIFIED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "unverified",
  },
  youtube: {
    source: "YouTube Data API v3",
    acquisitionMethod:
      "Official Google YouTube Data API v3 (API key; public Non-Authorized Data only). NORO-owned credential.",
    storagePermitted: true,
    redistributionPermitted: false,
    cachingPermitted: true,
    permittedTtlSeconds: 2_592_000,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: "Data from YouTube. https://www.youtube.com",
    deletionRequirement:
      "Non-Authorized Data must be deleted or refreshed within 30 calendar days (YouTube Developer Policies III.E.4.d). Do not store audiovisual content.",
    refreshPolicy:
      "TTL cache only — not a YouTube substitute. Search 900s, video/playlist 3600s, comments 900s, channel ≤6h, hard cap 30 days. Refresh or delete. Retrieved 2026-09-16.",
    costModel:
      "Default quota: 100 search.list/day (1 unit/call) + 10,000 units/day other methods. No Google per-call invoice. FACT $0 within quota; quota units tracked separately.",
    classification: "YELLOW",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
  },
  wikidata: {
    source: "Wikidata",
    acquisitionMethod: "Official Wikidata API / wbsearchentities + wbgetentities (no key)",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "Wikidata, CC0.",
    deletionRequirement: null,
    refreshPolicy: "24h TTL. CC0 public domain. Retrieved 2026-09-16.",
    costModel: "Upstream $0. NORO infra ASSUMPTION $0.00002/uncached fetch.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  "world-bank": {
    source: "World Bank Open Data",
    acquisitionMethod: "Official World Bank API v2 (no key)",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "Source: World Bank Open Data. CC BY 4.0.",
    deletionRequirement: null,
    refreshPolicy: "24h TTL. Indicator values are unmodified. Retrieved 2026-09-16.",
    costModel: "Upstream $0. NORO infra ASSUMPTION $0.00002/uncached fetch.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  x: {
    source: "X (Twitter)",
    acquisitionMethod: "Official API — not configured",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: null,
    deletionRequirement: null,
    refreshPolicy: "Do not acquire.",
    costModel: "Paid API; redistribution typically restricted.",
    classification: "RED",
    legal: "NOT CLEARED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "unverified",
  },
  meta_instagram: {
    source: "Meta / Instagram Graph",
    acquisitionMethod: "Official Graph API — not configured",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: null,
    deletionRequirement: null,
    refreshPolicy: "Do not acquire.",
    costModel: "App review + typically customer OAuth.",
    classification: "BLOCKED",
    legal: "LEGAL_TERMS_UNVERIFIED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "unverified",
  },
  brave_search: {
    source: "Brave Search API",
    acquisitionMethod: "Official API",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: null,
    deletionRequirement: null,
    refreshPolicy: "Do not acquire.",
    costModel: "Paid; ToS forbids redistribute/resell of search results.",
    classification: "RED",
    legal: "NOT CLEARED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "forbidden",
  },
  apollo: {
    source: "Apollo.io",
    acquisitionMethod: "Official Apollo REST API (x-api-key). NORO-owned credential.",
    storagePermitted: true,
    redistributionPermitted: false,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: false,
    attributionRequirement: "Source: Apollo.io. Discovery results; not an Apollo database dump.",
    deletionRequirement: "Expire TTL cache. Do not build a competing contact corpus.",
    refreshPolicy:
      "TTL cache of customer-directed discovery ≤24h. Enrichment only on demand. Contact fields never bulk-stored. Retrieved 2026-09-16.",
    costModel:
      "Search 1 Apollo credit/page when the plan includes the endpoint. Free-plan discovery is blocked. Paid USD spend default $0.",
    classification: "YELLOW",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
  },
  coresignal: {
    source: "Coresignal Base Company / Employee / Job APIs",
    acquisitionMethod: "Official Coresignal CDAPI v2 (apikey header). NORO-owned trial credential.",
    storagePermitted: true,
    redistributionPermitted: false,
    cachingPermitted: true,
    permittedTtlSeconds: 604_800,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: false,
    attributionRequirement: "Source: Coresignal. Normalized NORO entities; raw collect payloads are not redistributed.",
    deletionRequirement: "Expire collected profiles at TTL. Search IDs may be cached 24h.",
    refreshPolicy:
      "Search/filter is free. Collect costs 10 Coresignal credits. Daily collect cap. Snapshot numeric facts NORO observed; do not claim Coresignal history. Retrieved 2026-09-16.",
    costModel: "Search $0. Collect 10 trial credits/record. Paid USD spend default $0. Hard collect cap 3/day.",
    classification: "YELLOW",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
  },
  "noro-store": {
    source: "NORO Data Store",
    acquisitionMethod: "Postgres store + intelligence graph",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "Per constituent source.",
    deletionRequirement: null,
    refreshPolicy: "Serve stored records. Upstream only on miss when licensed.",
    costModel: "Customer credits. Provider COGS $0 on STORE_HIT.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  "sec-edgar": {
    source: "SEC EDGAR public company tickers and submissions",
    acquisitionMethod: "Official HTTP JSON (www.sec.gov / data.sec.gov). User-Agent with contact required.",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 86_400,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "Source: SEC EDGAR.",
    deletionRequirement: null,
    refreshPolicy: "Re-fetch company_tickers.json daily. Submissions on demand. Fair-access rate guidance. Retrieved 2026-09-18.",
    costModel: "Upstream $0. NORO egress only. FACT $0 provider invoice.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  openalex: {
    source: "OpenAlex institutions (CC0)",
    acquisitionMethod: "Official OpenAlex API (api_key + mailto polite pool)",
    storagePermitted: true,
    redistributionPermitted: true,
    cachingPermitted: true,
    permittedTtlSeconds: 604_800,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: true,
    attributionRequirement: "Data from OpenAlex (https://openalex.org), CC0.",
    deletionRequirement: null,
    refreshPolicy: "Institution pages weekly. Do not treat as a private-company registry. Retrieved 2026-09-18.",
    costModel: "CC0 API. NORO egress only. FACT $0 provider invoice.",
    classification: "GREEN",
    legal: "CLEARED",
    storagePolicy: "reusable_attributed",
    redistributionPolicy: "permitted",
  },
  "common-crawl": {
    source: "Common Crawl CDX index metadata",
    acquisitionMethod: "CDX API against the latest CC-MAIN index. No WARC body dump.",
    storagePermitted: true,
    redistributionPermitted: false,
    cachingPermitted: true,
    permittedTtlSeconds: 604_800,
    derivativeNormalizedPermitted: true,
    customerFacingResalePermitted: false,
    attributionRequirement: "Common Crawl index capture metadata. Original URL remains the content source.",
    deletionRequirement: "Do not store WARC page bodies as a resale corpus.",
    refreshPolicy:
      "CDX metadata only for domains already in the NORO company graph. Availability is not a redistribution license for underlying pages. Retrieved 2026-09-18.",
    costModel: "Index HTTP. ASSUMPTION $0. Do not download WARC dumps in this loop.",
    classification: "YELLOW",
    legal: "CLEARED WITH CONDITIONS",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
  },
  opencorporates: {
    source: "OpenCorporates",
    acquisitionMethod: "Official API — bulk commercial reuse not licensed",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: null,
    deletionRequirement: null,
    refreshPolicy: "Do not bulk ingest until a commercial licence is confirmed.",
    costModel: "Unknown until licence.",
    classification: "RED",
    legal: "NOT CLEARED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "unverified",
  },
  "paid-sim": {
    source: "NORO paid-sim fixture",
    acquisitionMethod: "In-process synthetic. No network.",
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: "Synthetic NORO test fixture.",
    deletionRequirement: "Do not persist.",
    refreshPolicy: "Never stored.",
    costModel: "Synthetic ASSUMPTION. No vendor invoice.",
    classification: "YELLOW",
    legal: "CLEARED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "forbidden",
  },
  hunter: {
    source: "Hunter.io",
    acquisitionMethod: "Official API v2: email-finder/found (published addresses only) + email-verifier; X-API-KEY header",
    // Blocked: Hunter's public terms state no cache period (customer is an independent controller), and ToS §8
    // (no "similar or competitive service" without written consent) is unresolved for N0RO. Owner asked Hunter
    // for written clarification on 2026-10-13. Downloading the terms is not approval.
    storagePermitted: false,
    redistributionPermitted: false,
    cachingPermitted: false,
    permittedTtlSeconds: 0,
    retentionMaxSeconds: 90 * 86_400,
    derivativeNormalizedPermitted: false,
    customerFacingResalePermitted: false,
    attributionRequirement: "Source: Hunter.io (per-account lookup).",
    deletionRequirement: "N0RO policy: remove addresses from leads, drafts, approvals and receipts at 90 days at the latest; honour 451 claimed_email; opt-out suppressions are kept separately.",
    refreshPolicy: "Per-account on-demand lookup; never shared across accounts.",
    costModel: "Hunter pricing page (2026-10-13): 1 credit per address found (none when not found), 0.5 credit per verification (none when unknown). Capped by NORO_HUNTER_LOOKUP_CAP requests and NORO_HUNTER_CREDIT_CAP credits.",
    classification: "YELLOW",
    legal: "LEGAL_TERMS_UNVERIFIED",
    storagePolicy: "ttl_cache_noro_owned",
    redistributionPolicy: "forbidden",
    accountScopedOnly: true,
  },
};

export function licenseForProvider(providerId: string): SourceLicense {
  if (providerId === "ecb-xml") return SOURCE_LICENSES["frankfurter-ecb"]!;
  return (
    SOURCE_LICENSES[providerId] ?? {
      source: providerId,
      acquisitionMethod: "unknown",
      storagePermitted: false,
      redistributionPermitted: false,
      cachingPermitted: false,
      permittedTtlSeconds: 0,
      derivativeNormalizedPermitted: false,
      customerFacingResalePermitted: false,
      attributionRequirement: null,
      deletionRequirement: null,
      refreshPolicy: "Do not persist until licensed.",
      costModel: "unknown",
      classification: "BLOCKED",
      legal: "LEGAL_TERMS_UNVERIFIED",
      storagePolicy: "do_not_store",
      redistributionPolicy: "unverified",
    }
  );
}

export function canPersistProvider(providerId: string): boolean {
  const lic = licenseForProvider(providerId);
  return lic.storagePermitted && lic.storagePolicy !== "do_not_store";
}

export type RetentionPolicy = "none" | "ttl" | "append_only_observations" | "unknown";

export type SourcePolicies = {
  storagePolicy: StoragePolicy;
  retentionPolicy: RetentionPolicy;
  redistributionPolicy: RedistributionPolicy;
  derivedIntelligenceAllowed: boolean;
  attributionPolicy: string;
  providerCostPolicy: string;
};

export function sourcePolicies(providerId: string): SourcePolicies {
  const lic = licenseForProvider(providerId);
  const retentionPolicy: RetentionPolicy =
    lic.storagePolicy === "do_not_store"
      ? "none"
      : lic.storagePolicy === "reusable_attributed"
        ? "append_only_observations"
        : "ttl";
  return {
    storagePolicy: lic.storagePolicy,
    retentionPolicy,
    redistributionPolicy: lic.redistributionPolicy,
    derivedIntelligenceAllowed: lic.derivativeNormalizedPermitted,
    attributionPolicy: lic.attributionRequirement ?? "none",
    providerCostPolicy: lic.costModel,
  };
}
