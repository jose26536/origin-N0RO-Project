import type {
  DataProvider,
  DataProviderHealth,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";

type RateRow = { date?: string; base?: string; quote?: string; rate?: number };
type RateTable = { base: string; date: string | null; rates: Record<string, number> };

function parseRates(payload: unknown, fallbackBase: string): RateTable {
  if (Array.isArray(payload)) {
    const rows = payload as RateRow[];
    const rates: Record<string, number> = {};
    let date: string | null = null;
    let base = fallbackBase;
    for (const row of rows) {
      if (typeof row.quote === "string" && typeof row.rate === "number") {
        rates[row.quote.toUpperCase()] = row.rate;
      }
      if (typeof row.date === "string") date = row.date;
      if (typeof row.base === "string") base = row.base.toUpperCase();
    }
    return { base, date, rates };
  }
  if (payload && typeof payload === "object") {
    const obj = payload as {
      base?: string;
      date?: string;
      rates?: Record<string, number>;
      quote?: string;
      rate?: number;
    };
    if (obj.rates) {
      return {
        base: (obj.base ?? fallbackBase).toUpperCase(),
        date: obj.date ?? null,
        rates: obj.rates,
      };
    }
    if (typeof obj.quote === "string" && typeof obj.rate === "number") {
      return {
        base: (obj.base ?? fallbackBase).toUpperCase(),
        date: obj.date ?? null,
        rates: { [obj.quote.toUpperCase()]: obj.rate },
      };
    }
  }
  return { base: fallbackBase, date: null, rates: {} };
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string): MoneyTag {
  return { amountUsd, kind: "ASSUMPTION", note };
}

function raw(value: unknown): { provenance: "raw"; value: unknown } {
  return { provenance: "raw", value };
}

export function createFrankfurterProvider(opts?: {
  fetchImpl?: FetchLike;
  baseUrl?: string;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const baseUrl = opts?.baseUrl ?? "https://api.frankfurter.dev";
  let requests = 0;
  let errors = 0;
  let healthy: DataProviderHealth = "up";

  async function loadRates(base: string): Promise<RateTable> {
    const url = `${baseUrl}/v2/rates?base=${encodeURIComponent(base)}&providers=ECB`;
    const res = await fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`frankfurter_http_${res.status}`);
    return parseRates(await res.json(), base);
  }

  const provider: DataProvider = {
    id: "frankfurter-ecb",
    capabilityId: "fx.latest",
    supports(action) {
      return action === "latest" || action === "convert";
    },
    estimateCost() {
      return money(0.00001, "Free upstream + NORO cache");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      try {
        const base = String(input.base ?? "EUR").toUpperCase();
        const table = await loadRates(base);
        const rates = table.rates;
        const date = table.date;
        if (Object.keys(rates).length === 0) {
          throw new Error("empty_rate_table");
        }
        if (input.action === "convert" || input.amount != null) {
          const quote = String(input.quote ?? input.to ?? "").toUpperCase();
          const amount = Number(input.amount ?? 1);
          const rate = quote === base ? 1 : rates[quote];
          if (!Number.isFinite(amount) || rate == null) {
            errors += 1;
            return {
              ok: false,
              code: "unknown_currency",
              message: "Currency pair is not in the ECB reference set.",
              retryable: false,
            };
          }
          const converted = Math.round(amount * rate * 1e8) / 1e8;
          return {
            ok: true,
            raw: table,
            normalized: {
              fields: {
                base: raw(base),
                quote: raw(quote),
                amount: raw(amount),
                rate: raw(rate),
                converted: raw(converted),
                date: raw(date),
                source: raw("ECB statistics"),
              },
            },
            costUsd: 0.00001,
            costKind: "ASSUMPTION",
          };
        }
        return {
          ok: true,
          raw: table,
          normalized: {
            fields: {
              base: raw(base),
              date: raw(date),
              rates: raw(rates),
              source: raw("ECB statistics"),
            },
          },
          costUsd: 0.00001,
          costKind: "ASSUMPTION",
        };
      } catch (error) {
        errors += 1;
        healthy = "down";
        return {
          ok: false,
          code: "upstream_failure",
          message: error instanceof Error ? error.message : "frankfurter_failed",
          retryable: true,
        };
      }
    },
    normalize(rawPayload): NormalizedRecord {
      const payload = rawPayload as { base?: string; date?: string; rates?: Record<string, number> };
      return {
        fields: {
          base: raw(payload.base ?? "EUR"),
          date: raw(payload.date ?? null),
          rates: raw(payload.rates ?? {}),
          source: raw("ECB statistics"),
        },
      };
    },
    async health() {
      return healthy;
    },
    usage() {
      return { requests, errors };
    },
  };

  return provider;
}

export function createStaticFxFallback(rates: Record<string, number>, fail = false): DataProvider {
  let requests = 0;
  let errors = 0;
  return {
    id: "ecb-xml",
    capabilityId: "fx.latest",
    supports(action) {
      return action === "latest" || action === "convert";
    },
    estimateCost() {
      return money(0.00001, "Cached ECB snapshot");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      if (fail) {
        errors += 1;
        return {
          ok: false,
          code: "upstream_failure",
          message: "ECB snapshot unavailable",
          retryable: true,
        };
      }
      const base = String(input.base ?? "EUR").toUpperCase();
      if (input.action === "convert" || input.amount != null) {
        const quote = String(input.quote ?? input.to ?? "").toUpperCase();
        const amount = Number(input.amount ?? 1);
        const rate = quote === base ? 1 : rates[quote];
        if (rate == null) {
          errors += 1;
          return {
            ok: false,
            code: "unknown_currency",
            message: "Currency pair is not in the ECB reference set.",
            retryable: false,
          };
        }
        return {
          ok: true,
          raw: { base, rates, date: "1970-01-01" },
          normalized: {
            fields: {
              base: raw(base),
              quote: raw(quote),
              amount: raw(amount),
              rate: raw(rate),
              converted: raw(Math.round(amount * rate * 1e8) / 1e8),
              date: raw("1970-01-01"),
              source: raw("ECB statistics"),
            },
          },
          costUsd: 0.00001,
          costKind: "ASSUMPTION",
        };
      }
      return {
        ok: true,
        raw: { base, rates, date: "1970-01-01" },
        normalized: {
          fields: {
            base: raw(base),
            date: raw("1970-01-01"),
            rates: raw(rates),
            source: raw("ECB statistics"),
          },
        },
        costUsd: 0.00001,
        costKind: "ASSUMPTION",
      };
    },
    normalize(rawPayload) {
      return { fields: { snapshot: raw(rawPayload) } };
    },
    async health() {
      return fail ? "down" : "up";
    },
    usage() {
      return { requests, errors };
    },
  };
}
