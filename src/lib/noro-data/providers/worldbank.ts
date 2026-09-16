import type {
  DataProvider,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string): MoneyTag {
  return { amountUsd, kind: "ASSUMPTION", note };
}

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

const UA = "NORO-Data/1.0 (https://n0ro.com/data; World Bank CC BY 4.0 client)";

export function createWorldBankProvider(opts?: { fetchImpl?: FetchLike }): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  let requests = 0;
  let errors = 0;

  return {
    id: "world-bank",
    capabilityId: "market.indicator",
    supports(action) {
      return action === "indicator" || action === "search";
    },
    estimateCost() {
      return money(0.00002, "World Bank Open Data; NORO egress");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const indicator = String(input.indicator ?? input.id ?? "SP.POP.TOTL").trim();
      const country = String(input.country ?? "WLD").trim().toUpperCase();
      if (!indicator) {
        errors += 1;
        return {
          ok: false,
          code: "invalid_query",
          message: "indicator is required",
          retryable: false,
        };
      }
      try {
        const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?format=json&per_page=5&mrnev=5`;
        const res = await fetchImpl(url, {
          headers: { accept: "application/json", "user-agent": UA },
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          errors += 1;
          return {
            ok: false,
            code: "upstream_failure",
            message: `worldbank_http_${res.status}`,
            retryable: res.status >= 500,
          };
        }
        const payload = (await res.json()) as unknown;
        const rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
        const points = (rows as Array<Record<string, unknown>>)
          .filter((row) => row.value != null)
          .map((row) => ({
            country: (row.country as { value?: string } | undefined)?.value ?? country,
            countryIso: (row.countryiso3code as string | undefined) ?? country,
            indicator: (row.indicator as { id?: string; value?: string } | undefined)?.id ?? indicator,
            indicatorName: (row.indicator as { value?: string } | undefined)?.value ?? null,
            year: row.date ?? null,
            value: row.value ?? null,
          }));
        if (points.length === 0) {
          errors += 1;
          return {
            ok: false,
            code: "not_found",
            message: "World Bank returned no observations for that indicator/country.",
            retryable: false,
          };
        }
        return {
          ok: true,
          raw: { kind: "world-bank", indicator, country },
          normalized: {
            fields: {
              indicator: raw(indicator),
              country: raw(country),
              observations: raw(points),
              latest: raw(points[0] ?? null),
              source: raw("World Bank Open Data"),
              attribution: raw("Source: World Bank Open Data. CC BY 4.0."),
            },
          },
          costUsd: 0.00002,
          costKind: "ASSUMPTION",
        };
      } catch (error) {
        errors += 1;
        return {
          ok: false,
          code: "upstream_failure",
          message: error instanceof Error ? error.message : "worldbank_failed",
          retryable: true,
        };
      }
    },
    normalize(rawPayload): NormalizedRecord {
      return { fields: { raw: raw(rawPayload) } };
    },
    async health() {
      return "up";
    },
    usage() {
      return { requests, errors };
    },
  };
}
