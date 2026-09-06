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

export function createIpinfoLiteProvider(opts?: {
  fetchImpl?: FetchLike;
  token?: string;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const token = opts?.token ?? process.env.IPINFO_LITE_TOKEN?.trim();
  let requests = 0;
  let errors = 0;

  return {
    id: "ipinfo-lite",
    capabilityId: "geo.lookup",
    supports(action) {
      return action === "lookup";
    },
    estimateCost() {
      return money(0.00002, "IPinfo Lite is free; NORO egress");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const ip = String(input.ip ?? "").trim();
      if (!ip) {
        errors += 1;
        return {
          ok: false,
          code: "invalid_ip",
          message: "ip is required",
          retryable: false,
        };
      }
      if (!token) {
        errors += 1;
        return {
          ok: false,
          code: "provider_unconfigured",
          message:
            "IPinfo Lite token is not configured. No master credential is stored in the repo.",
          retryable: false,
        };
      }
      try {
        const res = await fetchImpl(
          `https://api.ipinfo.io/lite/${encodeURIComponent(ip)}?token=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(8_000) },
        );
        if (!res.ok) {
          errors += 1;
          return {
            ok: false,
            code: "upstream_failure",
            message: `ipinfo_http_${res.status}`,
            retryable: res.status >= 500,
          };
        }
        const payload = (await res.json()) as Record<string, unknown>;
        return {
          ok: true,
          raw: payload,
          normalized: {
            fields: {
              ip: raw(payload.ip ?? ip),
              country: raw(payload.country ?? null),
              countryCode: raw(payload.country_code ?? null),
              continent: raw(payload.continent ?? null),
              asn: raw(payload.asn ?? null),
              asName: raw(payload.as_name ?? null),
              attribution: raw("IP address data is powered by IPinfo"),
              license: raw("CC BY-SA 4.0"),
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
          message: error instanceof Error ? error.message : "ipinfo_failed",
          retryable: true,
        };
      }
    },
    normalize(rawPayload): NormalizedRecord {
      const payload = rawPayload as Record<string, unknown>;
      return { fields: { ip: raw(payload.ip ?? null) } };
    },
    async health() {
      return token ? "up" : "degraded";
    },
    usage() {
      return { requests, errors };
    },
  };
}
