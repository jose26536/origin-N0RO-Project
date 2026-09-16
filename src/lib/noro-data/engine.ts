import { canonicalKeyFor } from "./canonical";
import type { DataLayer, StoreOrigin, StoredRecord } from "./data-layer";
import { licenseForProvider } from "./licensing";
import { flattenNormalized, type ProviderRouter, type RoutedResult } from "./router";
import type { CapabilitySpec, ProviderFetchResult } from "./types";

export type EngineResult = {
  result: ProviderFetchResult;
  providerId: string;
  cached: boolean;
  origin: StoreOrigin;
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

export function resultFromStored(
  spec: CapabilitySpec,
  input: Record<string, unknown>,
  record: StoredRecord,
): EngineResult {
  const fields = fieldsFromStored(record);
  const derived =
    spec.id === "fx.convert" ? convertFromRates(fields, input) : latestFromRates(fields);
  if (spec.id === "web.extract" || spec.id === "web.metadata") {
    return {
      result: successFromFields(fields, 0),
      providerId: record.providerId,
      cached: true,
      origin: "STORE_HIT",
    };
  }
  return {
    result: derived,
    providerId: record.providerId,
    cached: true,
    origin: spec.id === "fx.convert" ? "DERIVED" : "STORE_HIT",
  };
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

  if (spec.id === "content.search" || spec.id === "entity.profile") {
    return searchNoroStore(spec, input, opts.data);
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
    });
    return hit;
  }

  const { coalesced, value } = await opts.data.singleFlight(canonicalKey, async () => {
    const again = await opts.data.getFresh(canonicalKey);
    if (again) return { kind: "hit" as const, record: again, routed: null };
    const fetchInput =
      spec.id === "fx.convert" || spec.id === "fx.latest"
        ? { base: String(input.base ?? "EUR"), action: "latest" }
        : { ...input };
    const routed = await opts.router.route({
      primaryId: spec.primaryProviderId,
      fallbackId: spec.fallbackProviderId,
      action: spec.id.startsWith("fx.") ? "latest" : spec.action,
      input: fetchInput,
      cacheKey: canonicalKey,
      cacheTtlSeconds: spec.cacheTtlSeconds,
    });
    return { kind: "fetch" as const, record: null, routed };
  });

  if (value.kind === "hit" && value.record) {
    await opts.data.recordProviderEvent({
      providerId: value.record.providerId,
      capabilityId: spec.id,
      canonicalKey,
      costUsd: 0,
      kind: coalesced ? "coalesced" : "store_hit",
    });
    return resultFromStored(spec, input, value.record);
  }

  const routed = value.routed as RoutedResult;
  if (!routed.result.ok) {
    return {
      result: routed.result,
      providerId: routed.providerId,
      cached: false,
      origin: "UPSTREAM",
    };
  }

  const lic = licenseForProvider(routed.providerId);
  const persistCapability = spec.id === "fx.convert" ? "fx.latest" : spec.id;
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
  });

  if (spec.id === "fx.convert") {
    const derived = convertFromRates(flattenNormalized(routed.result).data, input);
    return {
      result: derived,
      providerId: routed.providerId,
      cached: false,
      origin: "REFRESH",
    };
  }

  return {
    result: routed.result,
    providerId: routed.providerId,
    cached: false,
    origin: stored ? "REFRESH" : "UPSTREAM",
  };
}

async function searchNoroStore(
  spec: CapabilitySpec,
  input: Record<string, unknown>,
  data: DataLayer,
): Promise<EngineResult> {
  const query = String(input.q ?? input.id ?? "").trim();
  const requested = String(input.sources ?? "web,fx")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const blocked = requested.filter((s) =>
    ["reddit", "youtube", "x", "twitter", "meta", "instagram", "tiktok"].includes(s),
  );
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
    reason: "LEGAL_TERMS_UNVERIFIED — NORO does not proxy this platform in V1.",
  }));
  return {
    result: successFromFields(
      {
        query,
        sources: requested,
        results,
        unavailable,
        note: "Normalized NORO Data Store search. Social platforms are not acquired.",
      },
      0,
    ),
    providerId: "noro-store",
    cached: results.length > 0,
    origin: "SEARCH",
  };
}
