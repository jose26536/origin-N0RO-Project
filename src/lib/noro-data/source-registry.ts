import { youtubeCredentialPresent } from "./secrets";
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

export type SourceRegistryRow = {
  source: string;
  endpoint: string;
  path: string;
  availability: SourceAvailability;
  authMode: AuthMode;
  credentialStatus: "present" | "missing" | "not_required" | "not_applicable";
  estimatedProviderCost: { amountUsd: number; kind: EvidenceKind; note: string };
  rateLimit: string;
  cacheTTL: number;
  freshnessSLA: number;
  storagePolicy: StoragePolicy;
  redistributionPolicy: RedistributionPolicy;
  attributionRequirement: string | null;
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
  const metaApp = Boolean(
    env.META_APP_ID?.trim() || env.FACEBOOK_APP_ID?.trim() || env.INSTAGRAM_APP_ID?.trim(),
  );

  const cap = (id: string) => CAPABILITIES.find((c) => c.id === id);

  const rows: SourceRegistryRow[] = [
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
      notes: "APP_REVIEW_REQUIRED. No Meta app credentials on this deployment.",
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
  ];

  return rows;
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

export function metaStatus(): {
  facebook: MetaCapabilityStatus;
  instagram: MetaCapabilityStatus;
  threads: MetaCapabilityStatus;
  detail: string;
} {
  return {
    facebook: "CREDENTIAL_BLOCKED",
    instagram: "CREDENTIAL_BLOCKED",
    threads: "CREDENTIAL_BLOCKED",
    detail: "No Meta app id, secret, or user token on Fly. APP_REVIEW_REQUIRED before any Graph call.",
  };
}
