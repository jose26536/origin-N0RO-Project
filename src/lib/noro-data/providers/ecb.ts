import type {
  DataProvider,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";
import { parseEcbXml } from "../intelligence";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string): MoneyTag {
  return { amountUsd, kind: "ASSUMPTION", note };
}

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

const UA = "NORO-Data/1.0 (https://n0ro.com/data; ECB statistics client)";
const DAILY = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";

export function createEcbXmlProvider(opts?: { fetchImpl?: FetchLike }): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  let requests = 0;
  let errors = 0;
  let lastHealth: "up" | "down" = "up";

  return {
    id: "ecb-xml",
    capabilityId: "fx.latest",
    supports(action) {
      return action === "latest" || action === "convert";
    },
    estimateCost() {
      return money(0.00001, "Official ECB XML; NORO egress");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      try {
        const res = await fetchImpl(DAILY, {
          headers: { accept: "application/xml,text/xml", "user-agent": UA },
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          errors += 1;
          lastHealth = "down";
          return {
            ok: false,
            code: "upstream_failure",
            message: `ecb_http_${res.status}`,
            retryable: res.status >= 500,
          };
        }
        const days = parseEcbXml(await res.text());
        const latest = days.at(-1);
        if (!latest) {
          errors += 1;
          return { ok: false, code: "upstream_failure", message: "empty_ecb_table", retryable: true };
        }
        lastHealth = "up";
        const base = String(input.base ?? "EUR").toUpperCase();
        if (base !== "EUR") {
          return {
            ok: false,
            code: "unknown_currency",
            message: "ECB XML fallback publishes EUR-base reference rates only.",
            retryable: false,
          };
        }
        if (input.action === "convert" || input.amount != null) {
          const quote = String(input.quote ?? input.to ?? "").toUpperCase();
          const amount = Number(input.amount ?? 1);
          const rate = quote === "EUR" ? 1 : latest.rates[quote];
          if (!Number.isFinite(amount) || rate == null) {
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
            raw: latest,
            normalized: {
              fields: {
                base: raw(base),
                quote: raw(quote),
                amount: raw(amount),
                rate: raw(rate),
                converted: raw(Math.round(amount * rate * 1e8) / 1e8),
                date: raw(latest.date),
                source: raw("ECB statistics"),
              },
            },
            costUsd: 0.00001,
            costKind: "ASSUMPTION",
          };
        }
        return {
          ok: true,
          raw: latest,
          normalized: {
            fields: {
              base: raw(base),
              date: raw(latest.date),
              rates: raw(latest.rates),
              source: raw("ECB statistics"),
            },
          },
          costUsd: 0.00001,
          costKind: "ASSUMPTION",
        };
      } catch (error) {
        errors += 1;
        lastHealth = "down";
        return {
          ok: false,
          code: "upstream_failure",
          message: error instanceof Error ? error.message : "ecb_failed",
          retryable: true,
        };
      }
    },
    normalize(rawPayload): NormalizedRecord {
      return { fields: { snapshot: raw(rawPayload) } };
    },
    async health() {
      return lastHealth;
    },
    usage() {
      return { requests, errors };
    },
  };
}
