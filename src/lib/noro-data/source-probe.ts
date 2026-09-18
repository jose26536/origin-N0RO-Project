import { OWNED_UA } from "./owned-network/util";
import { licenseForProvider, type RedistributionPolicy, type StoragePolicy } from "./licensing";
import {
  apolloApiKeyFromEnv,
  braveSearchApiKeyFromEnv,
  coresignalApiKeyFromEnv,
  youtubeApiKeyFromEnv,
} from "./secrets";
import type { EvidenceStatus } from "./source-evidence";

export type ProbeAuth = "none" | "api_key" | "app_credentials" | "missing";

export type SourceProbeResult = {
  id: string;
  name: string;
  AUTH: ProbeAuth;
  REAL_CALL: boolean;
  USEFUL_DATA: boolean;
  COST_OR_QUOTA: string;
  STORAGE_POLICY_STATUS: StoragePolicy;
  REDISTRIBUTION_POLICY_STATUS: RedistributionPolicy;
  NORO_USE_CASE: string;
  LAST_SUCCESS: string | null;
  FINAL_STATUS: EvidenceStatus;
  contribution: string;
  httpStatus: number | null;
  note: string;
  storedInCorpus: false | true;
};

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 8_000;
const CACHE_MS = 30 * 60 * 1000;

const g = globalThis as unknown as {
  __noroSourceProbes?: { at: number; results: SourceProbeResult[] };
};

function present(value: string | undefined, min = 8): string | null {
  const key = value?.trim() ?? "";
  if (key.length < min) return null;
  if (/^your[_-]?api[_-]?key$/i.test(key)) return null;
  return key;
}

async function jsonCall(
  fetchImpl: FetchLike,
  url: string,
  init?: RequestInit,
): Promise<{ status: number; json: unknown; text: string }> {
  const res = await fetchImpl(url, {
    ...init,
    headers: {
      "user-agent": OWNED_UA,
      accept: "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

function policy(providerId: string) {
  const lic = licenseForProvider(providerId);
  return {
    storage: lic.storagePolicy,
    redistribution: lic.redistributionPolicy,
  };
}

function fail(
  partial: Omit<SourceProbeResult, "REAL_CALL" | "USEFUL_DATA" | "LAST_SUCCESS" | "storedInCorpus" | "httpStatus"> & {
    REAL_CALL?: boolean;
    USEFUL_DATA?: boolean;
    LAST_SUCCESS?: string | null;
    httpStatus?: number | null;
  },
): SourceProbeResult {
  return {
    REAL_CALL: partial.REAL_CALL ?? false,
    USEFUL_DATA: partial.USEFUL_DATA ?? false,
    LAST_SUCCESS: partial.LAST_SUCCESS ?? null,
    storedInCorpus: false,
    httpStatus: partial.httpStatus ?? null,
    ...partial,
  };
}

async function probeSec(fetchImpl: FetchLike): Promise<SourceProbeResult> {
  const pol = policy("sec-edgar");
  try {
    const { status, json } = await jsonCall(
      fetchImpl,
      "https://data.sec.gov/submissions/CIK0000320193.json",
    );
    const row = json as { name?: string; cik?: string; tickers?: string[] } | null;
    const useful = status === 200 && Boolean(row?.name);
    return {
      id: "sec-edgar",
      name: "SEC EDGAR",
      AUTH: "none",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "Official public HTTP. FACT $0. Fair-access rate guidance.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Public-issuer identity on the canonical company graph.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "LIVE" : "NOT PROVEN",
      contribution: useful
        ? `Submissions profile for ${row?.name ?? "CIK 0000320193"}`
        : "SEC submissions call did not return a usable issuer profile.",
      httpStatus: status,
      note: "Bounded Apple CIK probe. Not a bulk ticker dump.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "sec-edgar",
      name: "SEC EDGAR",
      AUTH: "none",
      COST_OR_QUOTA: "Official public HTTP. FACT $0.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Public-issuer identity on the canonical company graph.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "SEC EDGAR is the owned-graph issuer feed.",
      note: error instanceof Error ? error.message : "sec_probe_failed",
    });
  }
}

async function probeOpenAlex(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("openalex");
  const key = present(env.OPENALEX_API_KEY, 8);
  const url = new URL("https://api.openalex.org/institutions");
  url.searchParams.set("per-page", "1");
  url.searchParams.set("mailto", "data@n0ro.com");
  if (key) url.searchParams.set("api_key", key);
  try {
    const { status, json } = await jsonCall(fetchImpl, url.toString());
    const results = (json as { results?: Array<{ display_name?: string; id?: string }> } | null)?.results ?? [];
    const useful = status === 200 && Boolean(results[0]?.display_name);
    return {
      id: "openalex",
      name: "OpenAlex",
      AUTH: key ? "api_key" : "none",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "CC0 API. FACT $0 provider invoice.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Research institutions joined onto the canonical graph.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "LIVE" : "NOT PROVEN",
      contribution: useful
        ? `Institution sample: ${results[0]?.display_name}`
        : "OpenAlex institutions call did not return a usable row.",
      httpStatus: status,
      note: "One-row institutions probe. Not a private-company registry.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "openalex",
      name: "OpenAlex",
      AUTH: key ? "api_key" : "none",
      COST_OR_QUOTA: "CC0 API. FACT $0.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Research institutions joined onto the canonical graph.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "OpenAlex institutions feed.",
      note: error instanceof Error ? error.message : "openalex_probe_failed",
    });
  }
}

async function probeCommonCrawl(fetchImpl: FetchLike): Promise<SourceProbeResult> {
  const pol = policy("common-crawl");
  try {
    const collinfo = await jsonCall(fetchImpl, "https://index.commoncrawl.org/collinfo.json");
    const rows = Array.isArray(collinfo.json)
      ? (collinfo.json as Array<{ id?: string }>)
      : [];
    const latest = rows.find((r) => typeof r.id === "string" && r.id.startsWith("CC-MAIN-"));
    if (!latest?.id || collinfo.status !== 200) {
      return fail({
        id: "common-crawl",
        name: "Common Crawl",
        AUTH: "none",
        REAL_CALL: collinfo.status > 0,
        httpStatus: collinfo.status,
        COST_OR_QUOTA: "Index HTTP. No WARC dump.",
        STORAGE_POLICY_STATUS: pol.storage,
        REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
        NORO_USE_CASE: "CDX metadata for domains already in the company graph.",
        FINAL_STATUS: "NOT PROVEN",
        contribution: "Common Crawl CDX metadata.",
        note: "collinfo.json did not return a CC-MAIN index.",
      });
    }
    const cdx = await jsonCall(
      fetchImpl,
      `https://index.commoncrawl.org/${latest.id}-index?url=${encodeURIComponent("apple.com")}/*&output=json&limit=1&filter=status:200`,
      { headers: { accept: "text/plain", "user-agent": OWNED_UA } },
    );
    const useful = cdx.status === 200 && cdx.text.trim().length > 0;
    return {
      id: "common-crawl",
      name: "Common Crawl",
      AUTH: "none",
      REAL_CALL: true,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "Index HTTP. No WARC body stored.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Capture metadata for known company domains. Not a page corpus.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "ON-DEMAND" : "NOT PROVEN",
      contribution: useful
        ? `CDX metadata for apple.com via ${latest.id}`
        : `Index ${latest.id} listed; CDX for apple.com returned no capture.`,
      httpStatus: cdx.status,
      note: "CDX metadata only. Page bodies are not stored.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "common-crawl",
      name: "Common Crawl",
      AUTH: "none",
      COST_OR_QUOTA: "Index HTTP. No WARC dump.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "CDX metadata for known company domains.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Common Crawl CDX metadata.",
      note: error instanceof Error ? error.message : "cc_probe_failed",
    });
  }
}

async function probeApollo(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("apollo");
  const key = apolloApiKeyFromEnv(env);
  if (!key) {
    return fail({
      id: "apollo",
      name: "Apollo",
      AUTH: "missing",
      COST_OR_QUOTA: "Customer-funded. Health is 0 credits.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "On-demand people/contact enrichment. Never a bulk owned-graph feed.",
      FINAL_STATUS: "PLAN BLOCKED",
      contribution: "Premium contact fallback.",
      note: "No Apollo key. Credential presence is required before a health probe.",
    });
  }
  try {
    const { status, json } = await jsonCall(fetchImpl, "https://api.apollo.io/api/v1/auth/health", {
      headers: { "x-api-key": key, accept: "application/json", "user-agent": "NORO-Data/1.0" },
    });
    const body = json as { healthy?: boolean; is_logged_in?: boolean } | null;
    const useful = status === 200 && body?.healthy === true;
    return {
      id: "apollo",
      name: "Apollo",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "auth/health = 0 credits. Search/enrich remain customer-funded.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Customer-funded on-demand enrichment. Emails/phones never fabricated.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "ON-DEMAND" : status === 403 ? "PLAN BLOCKED" : "NOT PROVEN",
      contribution: useful
        ? "Health check passed. Discovery/enrich stay on demand."
        : "Apollo health did not confirm a usable plan.",
      httpStatus: status,
      note: "No search or enrich call was made. API key is not treated as LIVE graph proof.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "apollo",
      name: "Apollo",
      AUTH: "api_key",
      COST_OR_QUOTA: "auth/health = 0 credits.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Customer-funded on-demand enrichment.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Premium contact fallback.",
      note: error instanceof Error ? error.message : "apollo_probe_failed",
    });
  }
}

async function probeCoresignal(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("coresignal");
  const key = coresignalApiKeyFromEnv(env);
  if (!key) {
    return fail({
      id: "coresignal",
      name: "Coresignal",
      AUTH: "missing",
      COST_OR_QUOTA: "Search/filter is free. Collect costs credits — not used in this probe.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Customer-funded collect. Not a bulk owned-graph feed.",
      FINAL_STATUS: "PLAN BLOCKED",
      contribution: "Premium company collect fallback.",
      note: "No Coresignal key.",
    });
  }
  try {
    const res = await fetchImpl("https://api.coresignal.com/cdapi/v2/company_base/search/filter?items_per_page=1", {
      method: "POST",
      headers: {
        apikey: key,
        accept: "application/json",
        "content-type": "application/json",
        "user-agent": "curl/8.5.0",
      },
      body: JSON.stringify({ name: "Apple" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = await res.json().catch(() => null);
    const useful = res.status === 200 && Array.isArray(json);
    return {
      id: "coresignal",
      name: "Coresignal",
      AUTH: "api_key",
      REAL_CALL: true,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "Search/filter FACT $0. Collect was not called.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "On-demand company collect after customer confirmation.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "ON-DEMAND" : res.status === 403 || res.status === 401 ? "PLAN BLOCKED" : "NOT PROVEN",
      contribution: useful
        ? `Free search returned ${Array.isArray(json) ? json.length : 0} id(s). Collect stays customer-funded.`
        : "Coresignal search did not confirm a usable plan.",
      httpStatus: res.status,
      note: "No collect/enrich. People emails/phones are not guessed.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "coresignal",
      name: "Coresignal",
      AUTH: "api_key",
      COST_OR_QUOTA: "Search/filter FACT $0. Collect not called.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "On-demand company collect.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Premium company collect fallback.",
      note: error instanceof Error ? error.message : "coresignal_probe_failed",
    });
  }
}

async function probeYoutube(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("youtube");
  const key = youtubeApiKeyFromEnv(env);
  if (!key) {
    return fail({
      id: "youtube",
      name: "YouTube",
      AUTH: "missing",
      COST_OR_QUOTA: "videos.list 1 unit of 10k/day. Search.list not used.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Public video metadata. Not a company-graph foundation.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Public YouTube metadata.",
      note: "No YouTube API key.",
    });
  }
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "id,snippet");
    url.searchParams.set("chart", "mostPopular");
    url.searchParams.set("maxResults", "1");
    url.searchParams.set("key", key);
    const { status, json } = await jsonCall(fetchImpl, url.toString());
    const items = (json as { items?: Array<{ id?: string }> } | null)?.items ?? [];
    const quota = status === 403 && JSON.stringify(json).toLowerCase().includes("quota");
    const useful = status === 200 && items.length > 0;
    return {
      id: "youtube",
      name: "YouTube",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "videos.list 1 unit / 10k daily. Search.list was not called.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "TTL video metadata. Audiovisual content is not stored.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "QUOTA LIMITED" : quota ? "QUOTA LIMITED" : "NOT PROVEN",
      contribution: useful
        ? "mostPopular videos.list returned 1 public video id."
        : "YouTube videos.list did not return a usable item.",
      httpStatus: status,
      note: "Not wired as an owned company-graph source.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "youtube",
      name: "YouTube",
      AUTH: "api_key",
      COST_OR_QUOTA: "videos.list 1 unit of 10k/day.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Public video metadata.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Public YouTube metadata.",
      note: error instanceof Error ? error.message : "youtube_probe_failed",
    });
  }
}

async function probeBrave(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("brave_search");
  const key = braveSearchApiKeyFromEnv(env);
  if (!key) {
    return fail({
      id: "brave",
      name: "Brave Search",
      AUTH: "missing",
      COST_OR_QUOTA: "Paid Search API. ToS forbid redistribute/resell.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Not a NORO corpus source. Probe only.",
      FINAL_STATUS: "PERMISSION REQUIRED",
      contribution: "Web search is not stored.",
      note: "No Brave Search key. Results would not be stored even with a key.",
    });
  }
  try {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", "n0ro.com");
    url.searchParams.set("count", "1");
    const { status, json } = await jsonCall(fetchImpl, url.toString(), {
      headers: { Accept: "application/json", "X-Subscription-Token": key, "user-agent": OWNED_UA },
    });
    const results = (json as { web?: { results?: unknown[] } } | null)?.web?.results ?? [];
    const useful = status === 200 && Array.isArray(results);
    return {
      id: "brave",
      name: "Brave Search",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "1 web search. Titles/snippets are not stored.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "forbidden",
      NORO_USE_CASE: "Not a corpus source. Brave ToS forbid redistribute/resell.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "ON-DEMAND" : status === 422 || status === 403 ? "PERMISSION REQUIRED" : "NOT PROVEN",
      contribution: useful
        ? `Search returned ${results.length} hit(s). Result bodies are discarded.`
        : "Brave Search call did not return a usable payload.",
      httpStatus: status,
      note: "do_not_store. Not joined to the company graph.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "brave",
      name: "Brave Search",
      AUTH: "api_key",
      COST_OR_QUOTA: "Paid Search API.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "forbidden",
      NORO_USE_CASE: "Not a NORO corpus source.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Web search is not stored.",
      note: error instanceof Error ? error.message : "brave_probe_failed",
    });
  }
}

async function probeNews(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const key = present(env.NEWS_API_KEY, 8);
  if (!key) {
    return fail({
      id: "news",
      name: "News API",
      AUTH: "missing",
      COST_OR_QUOTA: "NewsAPI developer keys are not a production redistribution license.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Researching only. Headlines are not stored as company facts.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "News is not a company-graph feed.",
      note: "No NEWS_API_KEY.",
    });
  }
  try {
    const url = new URL("https://newsapi.org/v2/sources");
    url.searchParams.set("language", "en");
    url.searchParams.set("apiKey", key);
    const { status, json } = await jsonCall(fetchImpl, url.toString());
    const sources = (json as { sources?: unknown[]; code?: string; message?: string } | null)?.sources ?? [];
    const useful = status === 200 && Array.isArray(sources) && sources.length > 0;
    const blocked = status === 401 || status === 429 || status === 426;
    return {
      id: "news",
      name: "News API",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "1 sources call. Headlines are discarded.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Not a stored company-graph source. LEGAL_TERMS_UNVERIFIED for resale.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "ON-DEMAND" : blocked ? "PLAN BLOCKED" : "NOT PROVEN",
      contribution: useful
        ? `sources endpoint returned ${sources.length} outlet(s). Not stored.`
        : "NewsAPI did not return a usable sources list.",
      httpStatus: status,
      note: "do_not_store. Not joined to the company graph.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "news",
      name: "News API",
      AUTH: "api_key",
      COST_OR_QUOTA: "NewsAPI quota.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Researching only.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "News is not a company-graph feed.",
      note: error instanceof Error ? error.message : "news_probe_failed",
    });
  }
}

async function probeAlphaVantage(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const key = present(env.ALPHA_VANTAGE_API_KEY, 8);
  if (!key) {
    return fail({
      id: "alpha-vantage",
      name: "Alpha Vantage",
      AUTH: "missing",
      COST_OR_QUOTA: "Free-tier 25 requests/day typical. Not a company-graph feed.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Market quote lookup. Not canonical company identity.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Market quotes.",
      note: "No ALPHA_VANTAGE_API_KEY.",
    });
  }
  try {
    const url = new URL("https://www.alphavantage.co/query");
    url.searchParams.set("function", "GLOBAL_QUOTE");
    url.searchParams.set("symbol", "IBM");
    url.searchParams.set("apikey", key);
    const { status, json } = await jsonCall(fetchImpl, url.toString());
    const quote = (json as { "Global Quote"?: { "01. symbol"?: string }; Note?: string; Information?: string } | null)?.[
      "Global Quote"
    ];
    const note = String(
      (json as { Note?: string; Information?: string } | null)?.Note ??
        (json as { Information?: string } | null)?.Information ??
        "",
    );
    const throttled = /frequency|premium|limit/i.test(note);
    const useful = status === 200 && Boolean(quote?.["01. symbol"]);
    return {
      id: "alpha-vantage",
      name: "Alpha Vantage",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "1 GLOBAL_QUOTE. Free-tier quota applies.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Market quote lookup. Not stored as company identity.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "QUOTA LIMITED" : throttled ? "QUOTA LIMITED" : "NOT PROVEN",
      contribution: useful
        ? `GLOBAL_QUOTE returned ${quote?.["01. symbol"]}. Quote is not stored on the company graph.`
        : "Alpha Vantage did not return a usable quote.",
      httpStatus: status,
      note: throttled ? note.slice(0, 180) : "Not a canonical company source.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "alpha-vantage",
      name: "Alpha Vantage",
      AUTH: "api_key",
      COST_OR_QUOTA: "Free-tier quota.",
      STORAGE_POLICY_STATUS: "do_not_store",
      REDISTRIBUTION_POLICY_STATUS: "unverified",
      NORO_USE_CASE: "Market quote lookup.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Market quotes.",
      note: error instanceof Error ? error.message : "alpha_probe_failed",
    });
  }
}

async function probeIpinfo(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("ipinfo-lite");
  const token = present(env.IPINFO_LITE_TOKEN, 8);
  if (!token) {
    return fail({
      id: "ipinfo",
      name: "IPinfo",
      AUTH: "missing",
      COST_OR_QUOTA: "Lite lookup. CC BY-SA 4.0.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "IP geolocation. Not company identity.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Lite IP lookup.",
      note: "No IPINFO_LITE_TOKEN.",
    });
  }
  try {
    const { status, json } = await jsonCall(
      fetchImpl,
      `https://api.ipinfo.io/lite/8.8.8.8?token=${encodeURIComponent(token)}`,
    );
    const row = json as { country?: string; as_name?: string } | null;
    const useful = status === 200 && Boolean(row?.country || row?.as_name);
    return {
      id: "ipinfo",
      name: "IPinfo",
      AUTH: "api_key",
      REAL_CALL: status > 0,
      USEFUL_DATA: useful,
      COST_OR_QUOTA: "1 Lite lookup. FACT $0 within Lite.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "IP geolocation for API abuse/context. Not a company-graph feed.",
      LAST_SUCCESS: useful ? new Date().toISOString() : null,
      FINAL_STATUS: useful ? "LIVE" : "NOT PROVEN",
      contribution: useful
        ? `Lite lookup 8.8.8.8 country=${row?.country ?? "n/a"}`
        : "IPinfo Lite did not return a usable row.",
      httpStatus: status,
      note: "Lite fields only. Paid IPinfo fields are not cleared.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "ipinfo",
      name: "IPinfo",
      AUTH: "api_key",
      COST_OR_QUOTA: "Lite lookup.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "IP geolocation.",
      FINAL_STATUS: "NOT PROVEN",
      contribution: "Lite IP lookup.",
      note: error instanceof Error ? error.message : "ipinfo_probe_failed",
    });
  }
}

async function probeMeta(fetchImpl: FetchLike, env: NodeJS.ProcessEnv): Promise<SourceProbeResult> {
  const pol = policy("meta_instagram");
  const appId = present(env.META_APP_ID || env.FACEBOOK_APP_ID, 5);
  const appSecret = present(env.META_APP_SECRET || env.FACEBOOK_APP_SECRET, 8);
  const userToken = present(env.META_USER_ACCESS_TOKEN || env.FACEBOOK_USER_ACCESS_TOKEN, 20);
  const pageToken = present(env.META_PAGE_ACCESS_TOKEN || env.FACEBOOK_PAGE_ACCESS_TOKEN, 20);
  if (!appId || !appSecret) {
    return fail({
      id: "meta",
      name: "Meta",
      AUTH: "missing",
      COST_OR_QUOTA: "Graph API. App ID/Secret is not page/user permission.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Social graph is not a company-graph source without reviewed tokens.",
      FINAL_STATUS: "PERMISSION REQUIRED",
      contribution: "Facebook/Instagram/Threads require app review + user/page tokens.",
      note: "No Meta App ID/Secret.",
    });
  }
  try {
    const tokenUrl = new URL("https://graph.facebook.com/oauth/access_token");
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("grant_type", "client_credentials");
    const tokenRes = await jsonCall(fetchImpl, tokenUrl.toString());
    const appToken = (tokenRes.json as { access_token?: string } | null)?.access_token;
    const authOk = tokenRes.status === 200 && Boolean(appToken);
    if (userToken || pageToken) {
      const probeUrl = `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(
        (pageToken || userToken)!,
      )}`;
      const me = await jsonCall(fetchImpl, probeUrl);
      const useful = me.status === 200 && Boolean((me.json as { id?: string } | null)?.id);
      return {
        id: "meta",
        name: "Meta",
        AUTH: "app_credentials",
        REAL_CALL: true,
        USEFUL_DATA: useful,
        COST_OR_QUOTA: "Graph /me with a user or page token.",
        STORAGE_POLICY_STATUS: pol.storage,
        REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
        NORO_USE_CASE: "Social is not mixed into the owned company graph in this revision.",
        LAST_SUCCESS: useful ? new Date().toISOString() : null,
        FINAL_STATUS: useful ? "ON-DEMAND" : "PERMISSION REQUIRED",
        contribution: useful
          ? "User/page token returned /me. Still not a company-graph feed."
          : "User/page token did not authorize /me.",
        httpStatus: me.status,
        note: "App ID/Secret alone is never treated as Graph permission.",
        storedInCorpus: false,
      };
    }
    return {
      id: "meta",
      name: "Meta",
      AUTH: "app_credentials",
      REAL_CALL: tokenRes.status > 0,
      USEFUL_DATA: false,
      COST_OR_QUOTA: "App token only. No user/page token.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Instagram/Facebook/Threads require reviewed user or page tokens.",
      LAST_SUCCESS: authOk ? new Date().toISOString() : null,
      FINAL_STATUS: "PERMISSION REQUIRED",
      contribution: authOk
        ? "App access token issued. Graph/Instagram/Facebook page access is not granted by App ID/Secret."
        : "Could not mint an app access token.",
      httpStatus: tokenRes.status,
      note: "PERMISSION REQUIRED. App credentials ≠ Graph permission.",
      storedInCorpus: false,
    };
  } catch (error) {
    return fail({
      id: "meta",
      name: "Meta",
      AUTH: "app_credentials",
      COST_OR_QUOTA: "Graph API.",
      STORAGE_POLICY_STATUS: pol.storage,
      REDISTRIBUTION_POLICY_STATUS: pol.redistribution,
      NORO_USE_CASE: "Social graph is permission-gated.",
      FINAL_STATUS: "PERMISSION REQUIRED",
      contribution: "Facebook/Instagram/Threads require app review.",
      note: error instanceof Error ? error.message : "meta_probe_failed",
    });
  }
}

export async function probeAllSources(opts?: {
  fetchImpl?: FetchLike;
  env?: NodeJS.ProcessEnv;
}): Promise<SourceProbeResult[]> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const env = opts?.env ?? process.env;
  return Promise.all([
    probeSec(fetchImpl),
    probeOpenAlex(fetchImpl, env),
    probeCommonCrawl(fetchImpl),
    probeApollo(fetchImpl, env),
    probeCoresignal(fetchImpl, env),
    probeYoutube(fetchImpl, env),
    probeBrave(fetchImpl, env),
    probeNews(fetchImpl, env),
    probeAlphaVantage(fetchImpl, env),
    probeIpinfo(fetchImpl, env),
    probeMeta(fetchImpl, env),
  ]);
}

export async function cachedSourceProbes(opts?: {
  fetchImpl?: FetchLike;
  env?: NodeJS.ProcessEnv;
  force?: boolean;
}): Promise<SourceProbeResult[]> {
  if (!opts?.force && g.__noroSourceProbes && Date.now() - g.__noroSourceProbes.at < CACHE_MS) {
    return g.__noroSourceProbes.results;
  }
  const results = await probeAllSources(opts);
  g.__noroSourceProbes = { at: Date.now(), results };
  return results;
}

export function resetSourceProbeCache() {
  g.__noroSourceProbes = undefined;
}
