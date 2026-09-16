import { isB2bCapability, runB2b } from "./b2b";
import { canonicalKeyFor } from "./canonical";
import { capabilityByPath } from "./catalog";
import type { DataLayer, StoreOrigin, StoredRecord } from "./data-layer";
import { licenseForProvider } from "./licensing";
import { flattenNormalized, type ProviderRouter, type RoutedResult } from "./router";
import { runSocialSearch, runUniversalSearch } from "./search";
import type { CapabilitySpec, ProviderFetchResult } from "./types";

export type EngineResult = {
  result: ProviderFetchResult;
  providerId: string;
  cached: boolean;
  origin: StoreOrigin;
  fetchedAt?: string;
  refreshedAt?: string;
  expiresAt?: string;
  attribution?: string | null;
  source?: string;
  quotaUnits?: number;
};

function fieldsFromStored(record: StoredRecord): Record<string, unknown> {
  try {
    return JSON.parse(record.normalizedPayload) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function successFromFields(
  fields: Record<string, unknown>,
  costUsd: number,
): Extract<ProviderFetchResult, { ok: true }> {
  const normalized: Extract<ProviderFetchResult, { ok: true }>["normalized"] = {
    fields: {},
  };
  for (const [key, value] of Object.entries(fields)) {
    normalized.fields[key] = { provenance: "raw", value };
  }
  return {
    ok: true,
    raw: fields,
    normalized,
    costUsd,
    costKind: "ASSUMPTION",
    quotaUnits: 0,
  };
}

function convertFromRates(
  fields: Record<string, unknown>,
  input: Record<string, unknown>,
): ProviderFetchResult {
  const base = String(fields.base ?? input.base ?? "EUR").toUpperCase();
  const quote = String(input.quote ?? input.to ?? "").toUpperCase();
  const amount = Number(input.amount ?? 1);
  const rates = (fields.rates ?? {}) as Record<string, number>;
  const rate = quote === base ? 1 : rates[quote];
  if (!Number.isFinite(amount) || rate == null) {
    return {
      ok: false,
      code: "unknown_currency",
      message: "Currency pair is not in the ECB reference set.",
      retryable: false,
    };
  }
  return successFromFields(
    {
      base,
      quote,
      amount,
      rate,
      converted: Math.round(amount * rate * 1e8) / 1e8,
      date: fields.date ?? null,
      source: "ECB statistics",
    },
    0,
  );
}

function latestFromRates(fields: Record<string, unknown>): ProviderFetchResult {
  return successFromFields(
    {
      base: fields.base,
      date: fields.date ?? null,
      rates: fields.rates ?? {},
      source: fields.source ?? "ECB statistics",
    },
    0,
  );
}

function provenanceFrom(record: StoredRecord): Pick<
  EngineResult,
  "fetchedAt" | "refreshedAt" | "expiresAt" | "attribution" | "source"
> {
  return {
    fetchedAt: record.fetchedAt,
    refreshedAt: record.refreshedAt,
    expiresAt: record.expiresAt,
    attribution: record.attribution,
    source: record.source,
  };
}

export function resultFromStored(
  spec: CapabilitySpec,
  input: Record<string, unknown>,
  record: StoredRecord,
): EngineResult {
  const fields = fieldsFromStored(record);
  const extra = provenanceFrom(record);
  void import("./intelligence")
    .then((mod) =>
      mod.ingestFromEngine(spec, input, successFromFields(fields, 0), record.providerId),
    )
    .catch(() => undefined);
  if (spec.id === "fx.convert") {
    return {
      result: convertFromRates(fields, input),
      providerId: record.providerId,
      cached: true,
      origin: "DERIVED",
      quotaUnits: 0,
      ...extra,
    };
  }
  if (spec.id === "fx.latest") {
    return {
      result: latestFromRates(fields),
      providerId: record.providerId,
      cached: true,
      origin: "STORE_HIT",
      quotaUnits: 0,
      ...extra,
    };
  }
  return {
    result: successFromFields(fields, 0),
    providerId: record.providerId,
    cached: true,
    origin: "STORE_HIT",
    quotaUnits: 0,
    ...extra,
  };
}

function quotaOf(result: ProviderFetchResult): number {
  return result.quotaUnits ?? 0;
}

export async function resolveFromStore(opts: {
  spec: CapabilitySpec;
  input: Record<string, unknown>;
  router: ProviderRouter;
  data: DataLayer;
}): Promise<EngineResult> {
  const spec = opts.spec;
  const input = opts.input;
  const canonicalKey = canonicalKeyFor(spec.id, input);

  if (spec.id === "content.search") {
    return searchNoroStore(spec, input, opts.data, opts.router);
  }
  if (spec.id === "search.multi") {
    return runUniversalSearch({ spec, input, router: opts.router, data: opts.data, resolve: resolveFromStore });
  }
  if (spec.id === "social.search") {
    return runSocialSearch({ spec, input, router: opts.router, data: opts.data, resolve: resolveFromStore });
  }

  const fresh = await opts.data.getFresh(canonicalKey);
  if (fresh) {
    const hit = resultFromStored(spec, input, fresh);
    await opts.data.recordProviderEvent({
      providerId: fresh.providerId,
      capabilityId: spec.id,
      canonicalKey,
      costUsd: 0,
      kind: spec.id === "fx.convert" ? "derived" : "store_hit",
      quotaUnits: 0,
    });
    return hit;
  }

  const { coalesced, value } = await opts.data.singleFlight(canonicalKey, async () => {
    const again = await opts.data.getFresh(canonicalKey);
    if (again) return { kind: "hit" as const, record: again, routed: null, b2b: null };
    if (isB2bCapability(spec.id)) {
      const b2b = await runB2b({ spec, input, router: opts.router, data: opts.data });
      return { kind: "b2b" as const, record: null, routed: null, b2b };
    }
    const fetchInput =
      spec.id === "fx.convert" || spec.id === "fx.latest"
        ? { base: String(input.base ?? "EUR"), action: "latest" }
        : spec.id === "content.video"
          ? { ...input, action: "video" }
          : { ...input, action: spec.action };
    const routed = await opts.router.route({
      primaryId: spec.primaryProviderId,
      fallbackId: spec.fallbackProviderId,
      action: spec.id.startsWith("fx.") ? "latest" : spec.action,
      input: fetchInput,
      cacheKey: canonicalKey,
      cacheTtlSeconds: spec.cacheTtlSeconds,
    });
    return { kind: "fetch" as const, record: null, routed, b2b: null };
  });

  if (value.kind === "hit" && value.record) {
    await opts.data.recordProviderEvent({
      providerId: value.record.providerId,
      capabilityId: spec.id,
      canonicalKey,
      costUsd: 0,
      kind: coalesced ? "coalesced" : "store_hit",
      quotaUnits: 0,
    });
    return resultFromStored(spec, input, value.record);
  }

  if (value.kind === "b2b" && value.b2b) {
    const b2b = value.b2b;
    const reused =
      b2b.origin === "STORE_HIT" || b2b.origin === "DERIVED" || b2b.origin === "SEARCH";
    if (!b2b.result.ok) {
      if (quotaOf(b2b.result) > 0) {
        await opts.data.recordProviderEvent({
          providerId: b2b.providerId,
          capabilityId: spec.id,
          canonicalKey,
          costUsd: 0,
          kind: "fetch",
          quotaUnits: quotaOf(b2b.result),
        });
      }
      return b2b;
    }
    const lic = licenseForProvider(b2b.providerId);
    const stored = await opts.data.put({
      capabilityId: spec.id,
      canonicalKey,
      providerId: b2b.providerId,
      payload: b2b.result.raw,
      normalized: flattenNormalized(b2b.result).data,
      ttlSeconds: Math.min(spec.cacheTtlSeconds, lic.permittedTtlSeconds || spec.cacheTtlSeconds),
      providerCostUsd: reused ? 0 : b2b.result.costUsd,
    });
    await opts.data.recordProviderEvent({
      providerId: b2b.providerId,
      capabilityId: spec.id,
      canonicalKey,
      costUsd: reused ? 0 : b2b.result.costUsd,
      kind: coalesced ? "coalesced" : reused ? (b2b.origin === "DERIVED" ? "derived" : "store_hit") : "fetch",
      quotaUnits: quotaOf(b2b.result),
    });
    try {
      const { ingestFromEngine } = await import("./intelligence");
      await ingestFromEngine(spec, input, b2b.result, b2b.providerId);
    } catch {
      /* intelligence ingest must not fail customer acquisition */
    }
    return {
      ...b2b,
      origin: reused ? b2b.origin : stored ? "REFRESH" : "UPSTREAM",
      fetchedAt: stored?.fetchedAt ?? b2b.fetchedAt,
      refreshedAt: stored?.refreshedAt ?? b2b.refreshedAt,
      expiresAt: stored?.expiresAt ?? b2b.expiresAt,
      attribution: stored?.attribution ?? b2b.attribution ?? lic.attributionRequirement,
      source: stored?.source ?? b2b.source ?? lic.source,
    };
  }

  const routed = value.routed as RoutedResult;
  if (!routed.result.ok) {
    if (quotaOf(routed.result) > 0) {
      await opts.data.recordProviderEvent({
        providerId: routed.providerId,
        capabilityId: spec.id,
        canonicalKey,
        costUsd: 0,
        kind: "fetch",
        quotaUnits: quotaOf(routed.result),
      });
    }
    return {
      result: routed.result,
      providerId: routed.providerId,
      cached: false,
      origin: "UPSTREAM",
      quotaUnits: quotaOf(routed.result),
    };
  }

  const lic = licenseForProvider(routed.providerId);
  const persistCapability =
    spec.id === "fx.convert" ? "fx.latest" : spec.id === "content.video" ? "youtube.video" : spec.id;
  const stored = await opts.data.put({
    capabilityId: persistCapability,
    canonicalKey,
    providerId: routed.providerId,
    payload: routed.result.raw,
    normalized: flattenNormalized(routed.result).data,
    ttlSeconds: Math.min(spec.cacheTtlSeconds, lic.permittedTtlSeconds || spec.cacheTtlSeconds),
    providerCostUsd: routed.result.costUsd,
  });

  await opts.data.recordProviderEvent({
    providerId: routed.providerId,
    capabilityId: spec.id,
    canonicalKey,
    costUsd: routed.result.costUsd,
    kind: coalesced ? "coalesced" : "fetch",
    quotaUnits: quotaOf(routed.result),
  });

  try {
    const { ingestFromEngine } = await import("./intelligence");
    await ingestFromEngine(spec, input, routed.result, routed.providerId);
  } catch {
    /* intelligence ingest must not fail customer acquisition */
  }

  if (spec.id === "fx.convert") {
    const derived = convertFromRates(flattenNormalized(routed.result).data, input);
    return {
      result: derived,
      providerId: routed.providerId,
      cached: false,
      origin: "REFRESH",
      fetchedAt: stored?.fetchedAt,
      refreshedAt: stored?.refreshedAt,
      expiresAt: stored?.expiresAt,
      attribution: stored?.attribution ?? lic.attributionRequirement,
      source: stored?.source ?? lic.source,
      quotaUnits: quotaOf(routed.result),
    };
  }

  return {
    result: routed.result,
    providerId: routed.providerId,
    cached: false,
    origin: stored ? "REFRESH" : "UPSTREAM",
    fetchedAt: stored?.fetchedAt,
    refreshedAt: stored?.refreshedAt,
    expiresAt: stored?.expiresAt,
    attribution: stored?.attribution ?? lic.attributionRequirement,
    source: stored?.source ?? lic.source,
    quotaUnits: quotaOf(routed.result),
  };
}

const BLOCKED_SOURCES = ["reddit", "x", "twitter", "meta", "instagram", "tiktok"];

async function searchNoroStore(
  spec: CapabilitySpec,
  input: Record<string, unknown>,
  data: DataLayer,
  router: ProviderRouter,
): Promise<EngineResult> {
  const query = String(input.q ?? input.id ?? "").trim();
  const requested = String(input.sources ?? "web,fx")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const blocked = requested.filter((s) => BLOCKED_SOURCES.includes(s));
  const stored = query ? await data.search(query, 20) : [];
  const results = stored.map((row) => {
    const fields = fieldsFromStored(row);
    return {
      id: row.id,
      type: row.capabilityId,
      title:
        (fields.title as string) ||
        (fields.base ? `FX ${String(fields.base)}` : row.canonicalKey),
      snippet:
        typeof fields.text === "string"
          ? String(fields.text).slice(0, 240)
          : typeof fields.description === "string"
            ? fields.description
            : row.attribution,
      url: typeof fields.url === "string" ? fields.url : undefined,
      source: row.source,
      providerId: row.providerId,
      provenance: row.provenance,
      fetchedAt: row.fetchedAt,
      expiresAt: row.expiresAt,
      redistributionPolicy: row.redistributionPolicy,
    };
  });

  const unavailable = blocked.map((source) => ({
    source,
    status: "not_served",
    reason: "LEGAL_TERMS_UNVERIFIED — NORO does not proxy this platform.",
  }));

  let youtubeOrigin: StoreOrigin | null = null;
  if (requested.includes("youtube") && query) {
    const ytSpec = capabilityByPath("youtube", "search");
    if (!ytSpec || !router.get("youtube")) {
      unavailable.push({
        source: "youtube",
        status: "provider_unconfigured",
        reason: "YouTube Data API v3 is not registered in this runtime.",
      });
    } else {
      const yt = await resolveFromStore({ spec: ytSpec, input: { q: query }, router, data });
      if (!yt.result.ok) {
        unavailable.push({
          source: "youtube",
          status: yt.result.code,
          reason: yt.result.message,
        });
      } else {
        youtubeOrigin = yt.origin;
        const ytFields = flattenNormalized(yt.result).data;
        const ytResults = Array.isArray(ytFields.results)
          ? (ytFields.results as Array<Record<string, unknown>>)
          : [];
        for (const item of ytResults) {
          results.push({
            id: String(item.id ?? ""),
            type: "youtube.search",
            title: String(item.title ?? ""),
            snippet: String(item.description ?? "").slice(0, 240),
            url: typeof item.url === "string" ? item.url : undefined,
            source: "YouTube Data API v3",
            providerId: "youtube",
            provenance: "noro_store",
            fetchedAt: yt.fetchedAt ?? new Date().toISOString(),
            expiresAt: yt.expiresAt ?? new Date(Date.now() + 900_000).toISOString(),
            redistributionPolicy: "forbidden",
          });
        }
      }
    }
  }

  return {
    result: successFromFields(
      {
        query,
        sources: requested,
        results,
        unavailable,
        youtubeOrigin,
        note:
          "Normalized NORO Data Store search. YouTube is acquired only when requested and a NORO-owned credential is configured. Reddit is not acquired.",
      },
      0,
    ),
    providerId: "noro-store",
    cached: results.length > 0 && youtubeOrigin !== "REFRESH",
    origin: "SEARCH",
    attribution: youtubeOrigin ? "Data from YouTube. https://www.youtube.com" : null,
    source: "NORO Data Store",
    quotaUnits: 0,
  };
}
