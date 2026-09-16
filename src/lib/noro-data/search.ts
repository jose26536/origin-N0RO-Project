import { capabilityByPath } from "./catalog";
import type { EngineResult } from "./engine";
import { flattenNormalized, type ProviderRouter } from "./router";
import { youtubeCredentialPresent } from "./secrets";
import type { DataLayer } from "./data-layer";
import type { CapabilitySpec, ProviderFetchResult } from "./types";

const BLOCKED = new Set(["reddit", "x", "twitter", "meta", "facebook", "instagram", "threads", "tiktok"]);

function success(fields: Record<string, unknown>): Extract<ProviderFetchResult, { ok: true }> {
  const normalized = { fields: {} as Record<string, { provenance: "raw"; value: unknown }> };
  for (const [k, v] of Object.entries(fields)) normalized.fields[k] = { provenance: "raw", value: v };
  return { ok: true, raw: fields, normalized, costUsd: 0, costKind: "ASSUMPTION", quotaUnits: 0 };
}

function looksLikeUrl(q: string) {
  return /^https?:\/\//i.test(q);
}

function looksLikeFx(q: string) {
  return /^[A-Za-z]{3}$/.test(q.trim());
}

export function resolveAutoSources(query: string, env: NodeJS.ProcessEnv = process.env): string[] {
  const sources = new Set<string>(["entity"]);
  if (youtubeCredentialPresent(env)) sources.add("youtube");
  if (looksLikeFx(query)) sources.add("fx");
  if (looksLikeUrl(query)) sources.add("web");
  return [...sources];
}

export async function runUniversalSearch(opts: {
  spec: CapabilitySpec;
  input: Record<string, unknown>;
  router: ProviderRouter;
  data: DataLayer;
  resolve: (args: {
    spec: CapabilitySpec;
    input: Record<string, unknown>;
    router: ProviderRouter;
    data: DataLayer;
  }) => Promise<EngineResult>;
}): Promise<EngineResult> {
  const query = String(opts.input.query ?? opts.input.q ?? "").trim();
  const rawSources = opts.input.sources;
  const requested = Array.isArray(rawSources)
    ? rawSources.map((s) => String(s).toLowerCase())
    : String(rawSources ?? "auto")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
  const auto = requested.includes("auto") || requested.length === 0;
  const sources = auto ? resolveAutoSources(query) : requested.filter((s) => !BLOCKED.has(s));
  const unavailable = requested.filter((s) => BLOCKED.has(s)).map((source) => ({
    source,
    status: "deferred",
    reason: "This network is deferred and is not acquired.",
  }));

  const hits: Array<Record<string, unknown>> = [];
  let anyRefresh = false;

  async function add(spec: CapabilitySpec | undefined, input: Record<string, unknown>, label: string) {
    if (!spec) return;
    const result = await opts.resolve({
      spec,
      input,
      router: opts.router,
      data: opts.data,
    });
    if (!result.result.ok) {
      unavailable.push({ source: label, status: result.result.code, reason: result.result.message });
      return;
    }
    if (result.origin === "REFRESH" || result.origin === "UPSTREAM") anyRefresh = true;
    const data = flattenNormalized(result.result).data;
    hits.push({
      source: label,
      origin: result.origin,
      provider: result.providerId,
      attribution: result.attribution ?? data.attribution ?? null,
      data,
    });
  }

  if (!query) {
    return {
      result: success({
        query,
        sources,
        results: [],
        unavailable,
        note: "query is required",
      }),
      providerId: "noro-store",
      cached: false,
      origin: "SEARCH",
    };
  }

  for (const source of sources) {
    if (source === "youtube") {
      await add(capabilityByPath("youtube", "search"), { q: query }, "youtube");
    } else if (source === "entity" || source === "wikidata") {
      await add(capabilityByPath("entity", "profile"), { q: query }, "entity");
    } else if (source === "fx") {
      await add(capabilityByPath("fx", "latest"), { base: query.toUpperCase() }, "fx");
    } else if (source === "web") {
      const url = looksLikeUrl(query) ? query : "";
      if (!url) {
        unavailable.push({
          source: "web",
          status: "skipped",
          reason: "web requires a customer-supplied http(s) URL.",
        });
      } else {
        await add(capabilityByPath("web", "metadata"), { url }, "web");
      }
    } else if (source === "market") {
      await add(
        capabilityByPath("market", "indicator"),
        { indicator: String(opts.input.indicator ?? "SP.POP.TOTL"), country: "WLD" },
        "market",
      );
    }
  }

  const seen = new Set<string>();
  const deduped = hits.filter((hit) => {
    const data = hit.data as Record<string, unknown>;
    const key = String(data.id ?? data.url ?? data.title ?? JSON.stringify(hit.source));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    result: success({
      query,
      sources,
      auto,
      results: deduped,
      unavailable,
      note: "Universal NORO search. Store-first. Blocked networks are listed, not fabricated.",
    }),
    providerId: "noro-store",
    cached: !anyRefresh && deduped.length > 0,
    origin: "SEARCH",
    source: "NORO Data Store",
  };
}

export async function runSocialSearch(opts: {
  spec: CapabilitySpec;
  input: Record<string, unknown>;
  router: ProviderRouter;
  data: DataLayer;
  resolve: (args: {
    spec: CapabilitySpec;
    input: Record<string, unknown>;
    router: ProviderRouter;
    data: DataLayer;
  }) => Promise<EngineResult>;
}): Promise<EngineResult> {
  const query = String(opts.input.query ?? opts.input.q ?? "").trim();
  const yt = capabilityByPath("youtube", "search");
  const unavailable = [
    { source: "reddit", status: "deferred", reason: "DEFERRED this launch." },
    { source: "x", status: "deferred", reason: "DEFERRED_PAID_PROVIDER." },
    { source: "tiktok", status: "deferred", reason: "DEFERRED_PROVIDER_VERIFICATION." },
    { source: "facebook", status: "credential_blocked", reason: "No Meta credentials." },
    { source: "instagram", status: "credential_blocked", reason: "No Instagram Graph credentials." },
    { source: "threads", status: "credential_blocked", reason: "No Threads credentials." },
  ];
  if (!yt || !opts.router.get("youtube")) {
    return {
      result: success({ query, results: [], unavailable, note: "YouTube provider is not registered." }),
      providerId: "noro-store",
      cached: false,
      origin: "SEARCH",
    };
  }
  const acquired = await opts.resolve({
    spec: yt,
    input: { q: query, pageToken: opts.input.pageToken },
    router: opts.router,
    data: opts.data,
  });
  if (!acquired.result.ok) {
    unavailable.unshift({ source: "youtube", status: acquired.result.code, reason: acquired.result.message });
    return {
      result: success({ query, results: [], unavailable }),
      providerId: "youtube",
      cached: false,
      origin: "SEARCH",
      quotaUnits: acquired.quotaUnits,
    };
  }
  const data = flattenNormalized(acquired.result).data;
  return {
    result: success({
      query,
      results: data.results ?? [],
      nextPageToken: data.nextPageToken ?? null,
      unavailable,
      attribution: data.attribution ?? "Data from YouTube. https://www.youtube.com",
    }),
    providerId: "youtube",
    cached: acquired.cached,
    origin: acquired.origin,
    fetchedAt: acquired.fetchedAt,
    refreshedAt: acquired.refreshedAt,
    attribution: acquired.attribution,
    source: acquired.source,
    quotaUnits: acquired.quotaUnits,
  };
}
