import { extractMetadata, htmlToText } from "../html";
import { assertPublicHttpUrl, UnsafeUrlError } from "../ssrf";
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

const MAX_BYTES = 1_000_000;

export function createNoroFetchProvider(opts?: {
  fetchImpl?: FetchLike;
  skipDns?: boolean;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  let requests = 0;
  let errors = 0;

  async function load(urlRaw: string) {
    const headers = {
      "user-agent": "NORO-Data/0.1 (+https://n0ro.com/data; customer-directed-fetch)",
      accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
    };
    let current = urlRaw;
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop += 1) {
      const url = await assertPublicHttpUrl(current, { skipDns: opts?.skipDns });
      res = await fetchImpl(url.toString(), {
        redirect: "manual",
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status < 300 || res.status >= 400) {
        const buf = new Uint8Array(await res.arrayBuffer());
        const sliced = buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf;
        const html = new TextDecoder("utf-8", { fatal: false }).decode(sliced);
        return { url: url.toString(), status: res.status, html };
      }
      const location = res.headers.get("location");
      if (!location) {
        throw new UnsafeUrlError("Redirect with no Location");
      }
      current = new URL(location, url).toString();
    }
    throw new UnsafeUrlError("Too many redirects");
  }

  return {
    id: "noro-fetch",
    capabilityId: "web.extract",
    supports(action) {
      return action === "extract" || action === "metadata";
    },
    estimateCost(input) {
      return input.action === "metadata"
        ? money(0.0002, "Single page fetch, metadata parse")
        : money(0.0004, "Single page fetch, text extract");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const urlRaw = String(input.url ?? "").trim();
      if (!urlRaw) {
        errors += 1;
        return {
          ok: false,
          code: "invalid_url",
          message: "url is required",
          retryable: false,
        };
      }
      try {
        const page = await load(urlRaw);
        if (page.status >= 400) {
          errors += 1;
          return {
            ok: false,
            code: "upstream_failure",
            message: `target_http_${page.status}`,
            retryable: page.status >= 500,
          };
        }
        const meta = extractMetadata(page.html);
        if (input.action === "metadata") {
          return {
            ok: true,
            raw: { status: page.status },
            normalized: {
              fields: {
                url: raw(page.url),
                title: raw(meta.title),
                description: raw(meta.description),
                ogTitle: raw(meta.ogTitle),
                ogDescription: raw(meta.ogDescription),
                canonical: raw(meta.canonical),
              },
            },
            costUsd: 0.0002,
            costKind: "ASSUMPTION",
          };
        }
        const text = htmlToText(page.html);
        return {
          ok: true,
          raw: { status: page.status, bytes: page.html.length },
          normalized: {
            fields: {
              url: raw(page.url),
              title: raw(meta.title),
              text: raw(text),
              truncated: raw(text.length >= 80_000),
            },
          },
          costUsd: 0.0004,
          costKind: "ASSUMPTION",
        };
      } catch (error) {
        errors += 1;
        if (error instanceof UnsafeUrlError) {
          return {
            ok: false,
            code: "unsafe_url",
            message: error.message,
            retryable: false,
          };
        }
        return {
          ok: false,
          code: "upstream_failure",
          message: error instanceof Error ? error.message : "fetch_failed",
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
