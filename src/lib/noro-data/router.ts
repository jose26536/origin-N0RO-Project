import { TtlCache } from "./cache";
import { CircuitBreaker } from "./circuit";
import type {
  DataProvider,
  FieldProvenance,
  ProviderFetchResult,
} from "./types";

export type RoutedResult = {
  result: ProviderFetchResult;
  providerId: string;
  cached: boolean;
};

export class ProviderRouter {
  private readonly breakers = new Map<string, CircuitBreaker>();
  private readonly cache = new TtlCache();
  private readonly inflight = new Map<string, Promise<RoutedResult>>();

  constructor(private readonly providers: DataProvider[]) {}

  private breaker(id: string) {
    let existing = this.breakers.get(id);
    if (!existing) {
      existing = new CircuitBreaker();
      this.breakers.set(id, existing);
    }
    return existing;
  }

  get(id: string) {
    return this.providers.find((p) => p.id === id);
  }

  async route(opts: {
    primaryId: string;
    fallbackId: string | null;
    action: string;
    input: Record<string, unknown>;
    cacheKey: string;
    cacheTtlSeconds: number;
  }): Promise<RoutedResult> {
    const hit = this.cache.get<RoutedResult>(opts.cacheKey);
    if (hit) return { ...hit, cached: true };

    const existing = this.inflight.get(opts.cacheKey);
    if (existing) return existing;

    const pending = this.execute(opts);
    this.inflight.set(opts.cacheKey, pending);
    try {
      const result = await pending;
      if (result.result.ok) {
        this.cache.set(opts.cacheKey, result, opts.cacheTtlSeconds);
      }
      return result;
    } finally {
      this.inflight.delete(opts.cacheKey);
    }
  }

  private async execute(opts: {
    primaryId: string;
    fallbackId: string | null;
    action: string;
    input: Record<string, unknown>;
  }): Promise<RoutedResult> {
    const order = [opts.primaryId, opts.fallbackId].filter(
      (id): id is string => Boolean(id),
    );
    let last: ProviderFetchResult | null = null;
    let lastId = order[0] ?? "none";

    for (const id of order) {
      const provider = this.get(id);
      if (!provider || !provider.supports(opts.action)) continue;
      const breaker = this.breaker(id);
      if (breaker.open) {
        last = {
          ok: false,
          code: "circuit_open",
          message: `Provider ${id} circuit is open`,
          retryable: true,
        };
        lastId = id;
        continue;
      }
      const result = await provider.fetch({ ...opts.input, action: opts.action });
      last = result;
      lastId = id;
      if (result.ok) {
        breaker.success();
        return { result, providerId: id, cached: false };
      }
      breaker.fail();
      if (!result.retryable) {
        return { result, providerId: id, cached: false };
      }
    }

    return {
      result: last ?? {
        ok: false,
        code: "providers_down",
        message: "No provider could serve this request. Data was not fabricated.",
        retryable: true,
      },
      providerId: lastId,
      cached: false,
    };
  }
}

export function flattenNormalized(result: Extract<ProviderFetchResult, { ok: true }>): {
  data: Record<string, unknown>;
  fieldProvenance: Record<string, FieldProvenance>;
} {
  const data: Record<string, unknown> = {};
  const fieldProvenance: Record<string, FieldProvenance> = {};
  for (const [key, field] of Object.entries(result.normalized.fields)) {
    data[key] = field.value;
    fieldProvenance[key] = field.provenance;
  }
  return { data, fieldProvenance };
}
