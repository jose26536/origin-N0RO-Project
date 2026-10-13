import { socialApiProjection } from "./social";
/** Additive HTTP view of existing NORO results. Never acquires, stores or verifies data. */
export type NoroCoreResponse<T = unknown> = {
  schemaVersion: "noro.core.v1";
  data: T | null;
  metadata: {
    requestId: string | null;
    capability: string | null;
    provider: string | null;
    source: unknown;
    provenance: unknown;
    confidence: number | null;
    freshness: {
      status: string | null;
      observedAt: string | null;
      fetchedAt: string | null;
      refreshedAt: string | null;
      ageDays: number | null;
      slaSeconds: number | null;
    };
    availability: unknown;
  };
  quota: {
    creditsUsed: number | null;
    creditsRemaining: number | null;
    providerUnits: number | null;
  };
  usage: unknown;
  errors: unknown[];
};

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}
function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function createNoroCoreResponse(body: Record<string, unknown>, now = Date.now()): NoroCoreResponse {
  const meta = object(body.meta);
  const data = object(body.data);
  const quote = object(meta.quote);
  const confidence = number(body.confidence ?? meta.confidence ?? data.confidence);
  const observedAt = text(body.observedAt ?? meta.observedAt ?? data.observedAt ?? data.lastChecked);
  const fetchedAt = text(meta.fetchedAt ?? body.fetchedAt);
  const refreshedAt = text(meta.refreshedAt ?? body.refreshedAt);
  const observationTime = Date.parse(observedAt ?? refreshedAt ?? fetchedAt ?? "");
  const errors = Array.isArray(body.errors) ? [...body.errors] : [];
  if (body.ok === false && typeof body.code === "string") {
    errors.push({ code: body.code, message: text(body.message) });
  }
  return {
    schemaVersion: "noro.core.v1",
    data: body.data ?? null,
    metadata: {
      requestId: text(body.requestId ?? body.request_id),
      capability: text(body.capability),
      provider: text(meta.provider ?? body.provider ?? data.provider),
      source: body.source ?? meta.source ?? data.source ?? null,
      provenance: body.provenance ?? body.fieldProvenance ?? data.provenance ?? null,
      // Collection-level confidence is never inferred from individual rows.
      confidence: confidence !== null && confidence >= 0 && confidence <= 1 ? confidence : null,
      freshness: {
        status: text(body.freshness ?? meta.freshness ?? data.freshness),
        observedAt,
        fetchedAt,
        refreshedAt,
        ageDays: Number.isFinite(observationTime) && observationTime <= now ? (now - observationTime) / 86_400_000 : null,
        slaSeconds: number(meta.freshnessSlaSeconds),
      },
      availability: body.availability ?? data.availability ?? null,
    },
    // These are existing developer-credit counters, not subscription allowances.
    quota: {
      creditsUsed: number(body.credits_used ?? body.creditsUsed ?? meta.credits_used ?? meta.creditsCharged),
      creditsRemaining: number(body.credits_remaining ?? body.creditsRemaining ?? meta.credits_remaining ?? meta.creditBalance),
      providerUnits: number(quote.providerUnits ?? meta.providerUnits),
    },
    usage: body.usage ?? null,
    errors,
  };
}

export function withNoroCoreResponse<T extends Record<string, unknown>>(body: T): T & { canonical: NoroCoreResponse } {
  const projected = socialApiProjection(body);
  return { ...body, ...projected, canonical: createNoroCoreResponse(projected) } as T & { canonical: NoroCoreResponse };
}
