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
};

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
    source: "YouTube Data API",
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
    costModel: "Quota + possible customer OAuth.",
    classification: "BLOCKED",
    legal: "LEGAL_TERMS_UNVERIFIED",
    storagePolicy: "do_not_store",
    redistributionPolicy: "unverified",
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
};

export function licenseForProvider(providerId: string): SourceLicense {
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
