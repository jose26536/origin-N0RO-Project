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
      "Normalized search over the NORO Data Store. Pass sources=youtube to acquire public YouTube search into the store (TTL cache, attribution required). Reddit is not acquired.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "Store search plus optional YouTube Data API v3 TTL cache (YouTube Developer Policies III.E.4; max 30 days; attribution required). Reddit/X/Meta are not served.",
    credits: 1,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 30,
    rateLimitPerMinute: 60,
    primaryProviderId: "noro-store",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0.00001, "ASSUMPTION", "Postgres read; YouTube only on miss"),
  },
  {
    id: "content.video",
    category: "content",
    action: "video",
    title: "Normalized video",
    summary:
      "Public video metadata via the NORO provider router. Current cleared source: YouTube Data API v3.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "YouTube Non-Authorized Data, TTL cache ≤30 days, attribution required, not a YouTube substitute. Retrieved 2026-09-16.",
    credits: 1,
    freshnessSlaSeconds: 3_600,
    cacheTtlSeconds: 3_600,
    rateLimitPerMinute: 30,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0, "FACT", "YouTube quota unit; $0 within free daily quota"),
  },
  {
    id: "entity.profile",
    category: "entity",
    action: "profile",
    title: "Entity profile",
    summary: "Normalized entity lookup. Current cleared source: Wikidata (CC0).",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED",
    legalNote: "Wikidata CC0. Store-first 24h TTL. Retrieved 2026-09-16.",
    credits: 1,
    freshnessSlaSeconds: 86_400,
    cacheTtlSeconds: 86_400,
    rateLimitPerMinute: 60,
    primaryProviderId: "wikidata",
    fallbackProviderId: null,
    commerciallyRedistributable: true,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0.00002, "ASSUMPTION", "Wikidata fetch + cache"),
  },
  {
    id: "youtube.search",
    category: "youtube",
    action: "search",
    title: "YouTube search",
    summary: "Public YouTube search. NORO owns the upstream key; customers use a noro_ key.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote:
      "Official YouTube Data API v3 search.list. Default 100 calls/day. TTL 900s. Attribution required. Retrieved 2026-09-16.",
    credits: 2,
    freshnessSlaSeconds: 900,
    cacheTtlSeconds: 900,
    rateLimitPerMinute: 20,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.004, "ASSUMPTION", "2 credits × $0.002"),
    internalCogsUsd: usd(0, "FACT", "1 search.list quota unit; $0 within free daily quota"),
  },
  {
    id: "youtube.video",
    category: "youtube",
    action: "video",
    title: "YouTube video",
    summary: "Public video snippet, duration, and statistics.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote: "videos.list Non-Authorized Data. Statistics TTL ≤30 days. Attribution required.",
    credits: 1,
    freshnessSlaSeconds: 3_600,
    cacheTtlSeconds: 3_600,
    rateLimitPerMinute: 30,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0, "FACT", "1 videos.list quota unit"),
  },
  {
    id: "youtube.channel",
    category: "youtube",
    action: "channel",
    title: "YouTube channel",
    summary: "Public channel snippet and statistics.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote: "channels.list. Subscriber/view counts are Non-Authorized statistics; TTL 6h, hard cap 30 days.",
    credits: 1,
    freshnessSlaSeconds: 21_600,
    cacheTtlSeconds: 21_600,
    rateLimitPerMinute: 30,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0, "FACT", "1 channels.list quota unit"),
  },
  {
    id: "youtube.comments",
    category: "youtube",
    action: "comments",
    title: "YouTube comments",
    summary: "Public comment threads where the video permits comments.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote: "commentThreads.list. comments_disabled is returned, not fabricated.",
    credits: 1,
    freshnessSlaSeconds: 900,
    cacheTtlSeconds: 900,
    rateLimitPerMinute: 20,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0, "FACT", "1 commentThreads.list quota unit"),
  },
  {
    id: "youtube.playlist",
    category: "youtube",
    action: "playlist",
    title: "YouTube playlist",
    summary: "Public playlist metadata and items.",
    state: "internal-beta",
    sourceClass: "C",
    legal: "CLEARED WITH CONDITIONS",
    legalNote: "playlists.list + playlistItems.list. TTL 3600s. Attribution required.",
    credits: 1,
    freshnessSlaSeconds: 3_600,
    cacheTtlSeconds: 3_600,
    rateLimitPerMinute: 20,
    primaryProviderId: "youtube",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0, "FACT", "2 quota units (playlist + items)"),
  },
  {
    id: "market.indicator",
    category: "market",
    action: "indicator",
    title: "World Bank indicator",
    summary: "Country or world indicator observations from World Bank Open Data.",
    state: "internal-beta",
    sourceClass: "D",
    legal: "CLEARED",
    legalNote: "World Bank Open Data CC BY 4.0. Unmodified observations + attribution. Retrieved 2026-09-16.",
    credits: 1,
    freshnessSlaSeconds: 86_400,
    cacheTtlSeconds: 86_400,
    rateLimitPerMinute: 60,
    primaryProviderId: "world-bank",
    fallbackProviderId: null,
    commerciallyRedistributable: true,
    accessible: true,
    sellingPricePerCallUsd: usd(0.002, "ASSUMPTION", "1 credit list"),
    internalCogsUsd: usd(0.00002, "ASSUMPTION", "World Bank fetch + cache"),
  },
  {
    id: "news.search",
    category: "news",
    action: "search",
    title: "News search",
    summary: "Not served. News redistribution terms are unverified.",
    state: "researching",
    sourceClass: "C",
    legal: "NOT CLEARED",
    legalNote: "NewsAPI / GNews free-tier terms typically forbid redistribution. LEGAL_TERMS_UNVERIFIED — not acquired.",
    credits: 1,
    freshnessSlaSeconds: 300,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 10,
    primaryProviderId: "none",
    fallbackProviderId: null,
    commerciallyRedistributable: false,
    accessible: false,
    sellingPricePerCallUsd: usd(0, "ASSUMPTION", "not served"),
    internalCogsUsd: usd(0, "FACT", "not acquired"),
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
  "entity.profile",
  "market.indicator",
] as const;

export type CustomerSurfaceStatus = "LIVE" | "COMING" | "REQUIRES PROVIDER APPROVAL";

export function customerSurfaceCatalog(): Array<{
  id: string;
  path: string;
  status: CustomerSurfaceStatus;
  summary: string;
}> {
  const live = new Set<string>(PUBLIC_LIVE_ENDPOINT_IDS);
  const approval = new Set([
    "youtube.search",
    "youtube.video",
    "youtube.channel",
    "youtube.comments",
    "youtube.playlist",
    "content.video",
    "geo.lookup",
  ]);
  const coming = new Set(["news.search", "content.search"]);
  return CAPABILITIES.filter((c) => live.has(c.id) || approval.has(c.id) || coming.has(c.id)).map(
    (c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      status: live.has(c.id)
        ? "LIVE"
        : approval.has(c.id)
          ? "REQUIRES PROVIDER APPROVAL"
          : "COMING",
      summary: c.summary,
    }),
  );
}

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
