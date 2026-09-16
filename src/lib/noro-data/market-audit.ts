export type MarketRecommendation =
  | "INTEGRATE"
  | "INTEGRATED"
  | "WAIT_FOR_CREDENTIAL"
  | "DO_NOT_INTEGRATE"
  | "DEFERRED";

export type MarketCategoryAudit = {
  category: string;
  MARKET_DEMAND: "very_high" | "high" | "medium" | "low";
  AVAILABLE_PROVIDERS: string[];
  FREE_QUOTA: string;
  PAID_COST: string;
  AUTH_REQUIREMENT: string;
  STORAGE_ALLOWED: "yes" | "ttl_only" | "no" | "unverified";
  REDISTRIBUTION_ALLOWED: "yes" | "no" | "unverified";
  ATTRIBUTION_REQUIRED: "yes" | "no" | "unverified";
  NORO_CACHE_VALUE: "very_high" | "high" | "medium" | "low";
  EXPECTED_MARGIN: "high" | "medium" | "low" | "negative" | "unknown";
  RECOMMENDATION: MarketRecommendation;
  notes: string;
};

export const MARKET_CATEGORY_AUDITS: MarketCategoryAudit[] = [
  {
    category: "YouTube / content",
    MARKET_DEMAND: "very_high",
    AVAILABLE_PROVIDERS: ["YouTube Data API v3 (official)"],
    FREE_QUOTA: "100 search.list/day + 10k other units/day (2026-09-15 docs)",
    PAID_COST: "No public per-call SKU; quota increase is a Google process",
    AUTH_REQUIREMENT: "NORO-owned API key. Not customer OAuth for public data.",
    STORAGE_ALLOWED: "ttl_only",
    REDISTRIBUTION_ALLOWED: "no",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "very_high",
    EXPECTED_MARGIN: "high",
    RECOMMENDATION: "WAIT_FOR_CREDENTIAL",
    notes:
      "Search is capped at 100/day. Store-first is the product. Implemented; LIVE only with YOUTUBE_DATA_API_KEY.",
  },
  {
    category: "Search / web",
    MARKET_DEMAND: "very_high",
    AVAILABLE_PROVIDERS: ["NORO-owned fetch (live)", "Brave Search", "Serper", "Bing"],
    FREE_QUOTA: "NORO fetch is customer-directed. Brave/Serper are paid.",
    PAID_COST: "SERP typically ~$1–5 / 1k (third-party list prices, ASSUMPTION)",
    AUTH_REQUIREMENT: "API key for SERP vendors",
    STORAGE_ALLOWED: "ttl_only",
    REDISTRIBUTION_ALLOWED: "no",
    ATTRIBUTION_REQUIRED: "unverified",
    NORO_CACHE_VALUE: "high",
    EXPECTED_MARGIN: "low",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "Brave ToS forbid redistribute/resell. Web extract/metadata already live as a fetch service.",
  },
  {
    category: "News",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["NewsAPI", "GNews", "Guardian Open Platform"],
    FREE_QUOTA: "Dev keys exist; commercial redistribution usually restricted",
    PAID_COST: "NewsAPI business tiers; Guardian has a free open platform with attribution",
    AUTH_REQUIREMENT: "API key",
    STORAGE_ALLOWED: "unverified",
    REDISTRIBUTION_ALLOWED: "unverified",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "high",
    EXPECTED_MARGIN: "unknown",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "LEGAL_TERMS_UNVERIFIED. news.search is catalogued as researching, not served.",
  },
  {
    category: "Finance / markets",
    MARKET_DEMAND: "very_high",
    AVAILABLE_PROVIDERS: ["Frankfurter/ECB (live)", "World Bank Open Data", "Alpha Vantage", "Polygon"],
    FREE_QUOTA: "ECB/Frankfurter free. World Bank free. Polygon/Alpha Vantage paid beyond tiny demos.",
    PAID_COST: "Market-data vendors charge for delayed/real-time feeds.",
    AUTH_REQUIREMENT: "none for ECB + World Bank",
    STORAGE_ALLOWED: "yes",
    REDISTRIBUTION_ALLOWED: "yes",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "very_high",
    EXPECTED_MARGIN: "high",
    RECOMMENDATION: "INTEGRATED",
    notes: "fx.latest/convert live. market.indicator (World Bank) added this loop.",
  },
  {
    category: "Crypto",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["CoinGecko", "CoinCap"],
    FREE_QUOTA: "Demo keys; commercial ToS vary",
    PAID_COST: "CoinGecko Pro paid",
    AUTH_REQUIREMENT: "API key (required on current CoinGecko)",
    STORAGE_ALLOWED: "unverified",
    REDISTRIBUTION_ALLOWED: "unverified",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "high",
    EXPECTED_MARGIN: "medium",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "Need a dedicated key + redistribution review. HUMAN_CREDENTIAL_REQUIRED.",
  },
  {
    category: "Weather",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["Open-Meteo", "OpenWeather"],
    FREE_QUOTA: "Open-Meteo public host is non-commercial",
    PAID_COST: "Open-Meteo commercial license; OpenWeather paid plans",
    AUTH_REQUIREMENT: "contract or API key",
    STORAGE_ALLOWED: "unverified",
    REDISTRIBUTION_ALLOWED: "unverified",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "very_high",
    EXPECTED_MARGIN: "medium",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "CONTRACT_REQUIRED for commercial NORO resale of Open-Meteo.",
  },
  {
    category: "Geo / IP",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["IPinfo Lite"],
    FREE_QUOTA: "Lite API free with token",
    PAID_COST: "Paid IPinfo fields are NOT cleared for resale",
    AUTH_REQUIREMENT: "IPINFO_LITE_TOKEN",
    STORAGE_ALLOWED: "yes",
    REDISTRIBUTION_ALLOWED: "yes",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "very_high",
    EXPECTED_MARGIN: "high",
    RECOMMENDATION: "WAIT_FOR_CREDENTIAL",
    notes: "geo.lookup remains deferred until the Lite token is set. CC BY-SA 4.0.",
  },
  {
    category: "Company / business data",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["Companies House", "OpenCorporates"],
    FREE_QUOTA: "Companies House REST is free with a key",
    PAID_COST: "OpenCorporates commercial licenses",
    AUTH_REQUIREMENT: "API key",
    STORAGE_ALLOWED: "unverified",
    REDISTRIBUTION_ALLOWED: "unverified",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "high",
    EXPECTED_MARGIN: "medium",
    RECOMMENDATION: "WAIT_FOR_CREDENTIAL",
    notes: "Crown copyright reuse exists for Companies House but needs an operator key + attribution check.",
  },
  {
    category: "E-commerce / product data",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["Amazon PA-API", "Open Food Facts"],
    FREE_QUOTA: "Open Food Facts is open. Amazon PA-API is restricted.",
    PAID_COST: "Amazon associates + PA-API terms",
    AUTH_REQUIREMENT: "Amazon credentials / associate account",
    STORAGE_ALLOWED: "unverified",
    REDISTRIBUTION_ALLOWED: "no",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "medium",
    EXPECTED_MARGIN: "negative",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "Amazon PA-API redistribution is typically blocked. Do not scrape storefronts.",
  },
  {
    category: "Public datasets",
    MARKET_DEMAND: "medium",
    AVAILABLE_PROVIDERS: ["Wikidata", "World Bank", "data.gov"],
    FREE_QUOTA: "Free official APIs",
    PAID_COST: "$0 upstream",
    AUTH_REQUIREMENT: "none",
    STORAGE_ALLOWED: "yes",
    REDISTRIBUTION_ALLOWED: "yes",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "high",
    EXPECTED_MARGIN: "high",
    RECOMMENDATION: "INTEGRATED",
    notes: "Wikidata entity.profile + World Bank market.indicator this loop.",
  },
  {
    category: "Maps / location",
    MARKET_DEMAND: "very_high",
    AVAILABLE_PROVIDERS: ["Google Maps", "Mapbox", "OSM Nominatim"],
    FREE_QUOTA: "Tiny trials. Nominatim usage policy forbids heavy wrapping.",
    PAID_COST: "Google/Mapbox are expensive per-request",
    AUTH_REQUIREMENT: "API key + ToS",
    STORAGE_ALLOWED: "no",
    REDISTRIBUTION_ALLOWED: "no",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "medium",
    EXPECTED_MARGIN: "low",
    RECOMMENDATION: "DO_NOT_INTEGRATE",
    notes: "Maps ToS typically forbid competing tile/geocode resale.",
  },
  {
    category: "AI-accessible structured datasets",
    MARKET_DEMAND: "high",
    AVAILABLE_PROVIDERS: ["Wikidata", "World Bank", "ECB FX"],
    FREE_QUOTA: "Free official APIs already in NORO",
    PAID_COST: "$0 upstream",
    AUTH_REQUIREMENT: "noro_ customer key only",
    STORAGE_ALLOWED: "yes",
    REDISTRIBUTION_ALLOWED: "yes",
    ATTRIBUTION_REQUIRED: "yes",
    NORO_CACHE_VALUE: "very_high",
    EXPECTED_MARGIN: "high",
    RECOMMENDATION: "INTEGRATED",
    notes: "Normalized schema + store-first is the NORO advantage. Do not ingest scraped LLM corpora.",
  },
];

export const NEXT_5_RECOMMENDED_SOURCES = [
  {
    id: "youtube",
    reason: "Highest demand content API; store-first multiplies a 100/day search cap. Waiting on NORO Google key.",
  },
  {
    id: "wikidata",
    reason: "CC0 entities, no key, feeds entity.profile.",
  },
  {
    id: "world-bank",
    reason: "CC BY 4.0 macro series, no key, feeds market.indicator.",
  },
  {
    id: "ipinfo-lite",
    reason: "High demand geo with share-alike Lite. Needs IPINFO_LITE_TOKEN.",
  },
  {
    id: "companies-house",
    reason: "Free official UK company API after operator key + attribution. Next GREEN-candidate after geo.",
  },
] as const;
