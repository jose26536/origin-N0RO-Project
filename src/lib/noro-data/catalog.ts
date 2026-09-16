import type { CapabilitySpec, ScoredCandidate } from "./types";
import { computePriority } from "./scoring";
import { PORTFOLIO_POLICY } from "./policy";

const usd = (
  amountUsd: number,
  kind: "FACT" | "ASSUMPTION",
  note: string,
) => ({ amountUsd, kind, note });

export const CAPABILITIES: CapabilitySpec[] = [
  {
    id: "fx.latest",
    category: "fx",
    action: "latest",
    title: "Latest FX reference rates",
    summary:
      "Daily reference rates with ECB attribution. Not a live trading feed.",
    state: "internal-beta",
    sourceClass: "D",
    legal: "CLEARED",
    legalNote:
      "ECB/ESCB reuse policy: free reuse with source quoted and statistics unmodified. Retrieved 2026-09-06.",
    credits: 1,
    freshnessSlaSeconds: 86_400,
    cacheTtlSeconds: 3_600,
    rateLimitPerMinute: 60,
    primaryProviderId: "frankfurter-ecb",
    fallbackProviderId: "ecb-xml",
    commerciallyRedistributable: true,
    accessible: true,
    sellingPricePerCallUsd: usd(
      0.002,
      "ASSUMPTION",
      "List price until Stage 13 willingness-to-pay data exists",
    ),
    internalCogsUsd: usd(
      0.00001,
      "ASSUMPTION",
      "Cached fetch of a free upstream; infra only",
    ),
  },
  {
    id: "fx.convert",
    category: "fx",
    action: "convert",
    title: "FX convert",
    summary:
      "Convert an amount using the same daily ECB-attributed reference rate.",
    state: "internal-beta",
    sourceClass: "D",
    legal: "CLEARED",
    legalNote:
      "Derived from unmodified ECB reference rates with source quoted. Retrieved 2026-09-06.",
    credits: 1,
    freshnessSlaSeconds: 86_400,
    cacheTtlSeconds: 3_600,
    rateLimitPerMinute: 60,
    primaryProviderId: "frankfurter-ecb",
    fallbackProviderId: "ecb-xml",
    commerciallyRedistributable: true,
    accessible: true,
    sellingPricePerCallUsd: usd(
      0.002,
      "ASSUMPTION",
      "List price until Stage 13 willingness-to-pay data exists",
    ),
    internalCogsUsd: usd(
      0.00001,
      "ASSUMPTION",
      "Cached fetch of a free upstream; infra only",
    ),
  },
  {
    id: "geo.lookup",
    category: "geo",
    action: "lookup",
    title: "IP country lookup",
    summary:
      "Country-level IP geolocation and ASN. Attribution and share-alike apply.",
    state: "deferred",
    sourceClass: "D",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "IPinfo Lite is CC BY-SA 4.0 (attribution + share-alike). Paid IPinfo datasets are NOT cleared for resale. Retrieved 2026-09-06.",
    credits: 1,
    freshnessSlaSeconds: 86_400,
    cacheTtlSeconds: 86_400,
    rateLimitPerMinute: 60,
    primaryProviderId: "ipinfo-lite",
    fallbackProviderId: null,
    commerciallyRedistributable: true,
    accessible: true,
    sellingPricePerCallUsd: usd(
      0.002,
      "ASSUMPTION",
      "List price until Stage 13 willingness-to-pay data exists",
    ),
    internalCogsUsd: usd(
      0.00002,
      "ASSUMPTION",
      "Lite API is free; COGS is NORO egress + cache",
    ),
  },
  {
    id: "web.extract",
    category: "web",
    action: "extract",
    title: "Extract clean text from a URL",
    summary:
      "Customer-directed fetch of a URL the caller supplies. No auth bypass, no CAPTCHA bypass.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "Service processes a URL on the customer's instruction. Target-site ToS still apply. Firecrawl/Jina wrapping is NOT CLEARED (resale/competitive-output clauses). Retrieved 2026-09-06.",
    credits: 5,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 20,
    primaryProviderId: "noro-fetch",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(
      0.01,
      "ASSUMPTION",
      "5 credits × $0.002 ASSUMPTION list",
    ),
    internalCogsUsd: usd(
      0.0004,
      "ASSUMPTION",
      "Bandwidth + CPU for a single page fetch",
    ),
  },
  {
    id: "web.metadata",
    category: "web",
    action: "metadata",
    title: "URL metadata",
    summary: "Title, description, and Open Graph fields from a customer-supplied URL.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "Same customer-directed fetch conditions as web.extract. Retrieved 2026-09-06.",
    credits: 2,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    primaryProviderId: "noro-fetch",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(
      0.004,
      "ASSUMPTION",
      "2 credits × $0.002 ASSUMPTION list",
    ),
    internalCogsUsd: usd(
      0.0002,
      "ASSUMPTION",
      "Bandwidth + CPU for a metadata-only parse",
    ),
  },
  {
    id: "content.search",
    category: "content",
    action: "search",
    title: "Search NORO stored intelligence",
    summary:
      "Normalized search over the NORO Data Store (FX + short-TTL web fetches). Social platforms are not acquired.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "Queries NORO-owned stored records only. Each hit carries provenance and redistributionPolicy. Reddit/YouTube/X/Meta are not served.",
    credits: 1,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 30,
    rateLimitPerMinute: 60,
    primaryProviderId: "noro-store",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0.00001, "ASSUMPTION", "Postgres read; no upstream"),
  },
  {
    id: "entity.profile",
    category: "entity",
    action: "profile",
    title: "Entity profile from NORO store",
    summary:
      "Lookup a currency, URL, or stored record by id. Returns provenance. Does not invent social profiles.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote: "Same store-only policy as content.search.",
    credits: 1,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 30,
    rateLimitPerMinute: 60,
    primaryProviderId: "noro-store",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0.00001, "ASSUMPTION", "Postgres read; no upstream"),
  },
];

export const CANDIDATES: ScoredCandidate[] = (
  [
    {
    id: "fx.reference-rates",
    title: "FX reference rates (ECB / Frankfurter)",
    axes: {
      demand: 6,
      margin: 10,
      buildDifficulty: 2,
      maintenanceRisk: 2,
      strategicFit: 6,
      defensibility: 2,
      synergy: 7,
      redistributionRisk: 1,
      proofability: 8,
      timeToRevenueWeeks: 1,
      upstreamDependencyRisk: 4,
    },
    willingnessToPay: {
      present: true,
      source:
        "Developers pay Fixer / exchangerate.host / Open Exchange Rates (RapidAPI monetized FX APIs). Offset: Frankfurter is free, so WTP is weaker than for extract/search.",
    },
    state: "internal-beta",
  },
  {
    id: "geo.ip-country",
    title: "IP country lookup (IPinfo Lite)",
    axes: {
      demand: 7,
      margin: 9,
      buildDifficulty: 2,
      maintenanceRisk: 2,
      strategicFit: 6,
      defensibility: 3,
      synergy: 5,
      redistributionRisk: 3,
      proofability: 8,
      timeToRevenueWeeks: 1,
      upstreamDependencyRisk: 6,
    },
    willingnessToPay: {
      present: true,
      source:
        "IPinfo paid plans and RapidAPI IP APIs show repeat billing. Lite is free at country-level, so paid conversion may require city/privacy fields we are NOT cleared to resell.",
    },
    state: "internal-beta",
  },
  {
    id: "weather.forecast",
    title: "Weather forecast (Open-Meteo)",
    axes: {
      demand: 8,
      margin: 8,
      buildDifficulty: 3,
      maintenanceRisk: 3,
      strategicFit: 5,
      defensibility: 3,
      synergy: 4,
      redistributionRisk: 2,
      proofability: 8,
      timeToRevenueWeeks: 3,
      upstreamDependencyRisk: 5,
    },
    willingnessToPay: {
      present: true,
      source:
        "OpenWeather / weatherapi.com self-serve paid plans. Open-Meteo free host is non-commercial; commercial needs a paid subscription (price not listed on 2026-09-06 pricing page).",
    },
    state: "researching",
  },
  {
    id: "web.extract",
    title: "Clean text from URL (NORO-owned fetch)",
    axes: {
      demand: 9,
      margin: 7,
      buildDifficulty: 6,
      maintenanceRisk: 7,
      strategicFit: 9,
      defensibility: 4,
      synergy: 8,
      redistributionRisk: 6,
      proofability: 9,
      timeToRevenueWeeks: 2,
      upstreamDependencyRisk: 3,
    },
    willingnessToPay: {
      present: true,
      source:
        "Firecrawl Hobby $19 / Standard $99 / Growth $399 / Scale $749 per month (https://www.firecrawl.dev/pricing retrieved 2026-09-06). HN threads on paying for scrape/search APIs.",
    },
    state: "internal-beta",
  },
  {
    id: "search.web",
    title: "Web search / SERP",
    axes: {
      demand: 9,
      margin: 5,
      buildDifficulty: 5,
      maintenanceRisk: 6,
      strategicFit: 8,
      defensibility: 3,
      synergy: 7,
      redistributionRisk: 9,
      proofability: 7,
      timeToRevenueWeeks: 4,
      upstreamDependencyRisk: 8,
    },
    willingnessToPay: {
      present: true,
      source:
        "HN May 2025: Serper ~$1–2/1k, Bright Data SERP ~$1.50/1k, Bing $15/1k, Brave paid. Repeat billing is real. Brave ToS forbid redistribute/resell of search results (retrieved 2026-09-06).",
    },
    state: "deferred",
  },
  {
    id: "social.public-posts",
    title: "Social public-post APIs",
    axes: {
      demand: 8,
      margin: 6,
      buildDifficulty: 8,
      maintenanceRisk: 9,
      strategicFit: 4,
      defensibility: 3,
      synergy: 3,
      redistributionRisk: 10,
      proofability: 6,
      timeToRevenueWeeks: 8,
      upstreamDependencyRisk: 9,
    },
    willingnessToPay: {
      present: true,
      source:
        "Pattern source only (SocialCrawl). Platform ToS typically prohibit scraping/resale. NOT CLEARED.",
    },
    state: "deferred",
  },
] as Omit<ScoredCandidate, "priority">[]
).map((c) => ({ ...c, priority: computePriority(c.axes) }));

export function capabilityByPath(
  category: string,
  action: string,
): CapabilitySpec | undefined {
  return CAPABILITIES.find((c) => c.category === category && c.action === action);
}

export const PUBLIC_LIVE_ENDPOINT_IDS = [
  "fx.latest",
  "fx.convert",
  "web.extract",
  "web.metadata",
] as const;

export function v1Endpoints(): CapabilitySpec[] {
  return CAPABILITIES.filter((c) =>
    ["internal-beta", "paid-beta", "live", "building"].includes(c.state),
  );
}

/** Customer-facing live surface. Other catalog rows stay callable for existing clients. */
export function publicLiveEndpoints(): CapabilitySpec[] {
  const allow = new Set<string>(PUBLIC_LIVE_ENDPOINT_IDS);
  return CAPABILITIES.filter((c) => allow.has(c.id));
}

export function candidatesAboveThreshold(): ScoredCandidate[] {
  return [...CANDIDATES]
    .filter((c) => c.priority >= PORTFOLIO_POLICY.priorityAdvanceThreshold)
    .sort((a, b) => b.priority - a.priority);
}
