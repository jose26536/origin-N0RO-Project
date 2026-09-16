import { TtlCache } from "./cache";
import { CircuitBreaker } from "./circuit";
import { licenseForProvider } from "./licensing";
import type {
  DataProvider,
  FieldProvenance,
  ProviderFetchResult,
} from "./types";

export type RoutedResult = {
  result: ProviderFetchResult;
  providerId: string;
  cached: boolean;
  scores?: ProviderScore[];
};

export type ProviderScore = {
  providerId: string;
  registered: boolean;
  supportsAction: boolean;
  circuitOpen: boolean;
  legalOk: boolean;
  classification: string;
  estimatedCostUsd: number;
  available: boolean;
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

  /** Score only the named candidates. Never invent a fallback provider. */
  scoreCandidates(ids: string[], action: string, input: Record<string, unknown>): ProviderScore[] {
    return ids.map((providerId) => {
      const provider = this.get(providerId);
      const lic = licenseForProvider(providerId);
      const legalOk =
        lic.classification === "GREEN" || lic.classification === "YELLOW";
      const circuitOpen = this.breaker(providerId).open;
      const supportsAction = Boolean(provider?.supports(action));
      return {
        providerId,
        registered: Boolean(provider),
        supportsAction,
        circuitOpen,
        legalOk,
        classification: lic.classification,
        estimatedCostUsd: provider?.estimateCost(input).amountUsd ?? Number.POSITIVE_INFINITY,
        available: Boolean(provider) && supportsAction && legalOk && !circuitOpen,
      };
    });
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
    const named = [opts.primaryId, opts.fallbackId].filter(
      (id): id is string => Boolean(id),
    );
    const scores = this.scoreCandidates(named, opts.action, opts.input);
    const order = scores
      .filter((s) => s.registered && s.supportsAction && s.legalOk)
      .sort((a, b) => {
        if (a.circuitOpen !== b.circuitOpen) return a.circuitOpen ? 1 : -1;
        if (a.providerId === opts.primaryId) return -1;
        if (b.providerId === opts.primaryId) return 1;
        return a.estimatedCostUsd - b.estimatedCostUsd;
      })
      .map((s) => s.providerId);

    let last: ProviderFetchResult | null = null;
    let lastId = named[0] ?? "none";

    for (const id of order) {
      const provider = this.get(id);
      if (!provider) continue;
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
        return { result, providerId: id, cached: false, scores };
      }
      breaker.fail();
      if (!result.retryable) {
        return { result, providerId: id, cached: false, scores };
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
      scores,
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
