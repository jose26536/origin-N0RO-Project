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

const UA = "NORO-Data/1.0 (https://n0ro.com/data; Wikidata CC0 client)";

export function createWikidataProvider(opts?: { fetchImpl?: FetchLike }): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  let requests = 0;
  let errors = 0;

  return {
    id: "wikidata",
    capabilityId: "entity.profile",
    supports(action) {
      return action === "profile" || action === "lookup";
    },
    estimateCost() {
      return money(0.00002, "Wikidata CC0; NORO egress");
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const q = String(input.q ?? input.id ?? "").trim();
      if (!q) {
        errors += 1;
        return { ok: false, code: "invalid_query", message: "q is required", retryable: false };
      }
      try {
        const searchUrl = new URL("https://www.wikidata.org/w/api.php");
        searchUrl.searchParams.set("action", "wbsearchentities");
        searchUrl.searchParams.set("search", q);
        searchUrl.searchParams.set("language", "en");
        searchUrl.searchParams.set("format", "json");
        searchUrl.searchParams.set("limit", "5");
        const searchRes = await fetchImpl(searchUrl.toString(), {
          headers: { accept: "application/json", "user-agent": UA },
          signal: AbortSignal.timeout(10_000),
        });
        if (!searchRes.ok) {
          errors += 1;
          return {
            ok: false,
            code: "upstream_failure",
            message: `wikidata_http_${searchRes.status}`,
            retryable: searchRes.status >= 500,
          };
        }
        const searchJson = (await searchRes.json()) as {
          search?: Array<{ id?: string; label?: string; description?: string; concepturi?: string }>;
        };
        const hits = searchJson.search ?? [];
        const top = hits[0];
        if (!top?.id) {
          errors += 1;
          return { ok: false, code: "not_found", message: "No Wikidata entity matched.", retryable: false };
        }
        let officialWebsite: string | null = null;
        try {
          const entUrl = new URL("https://www.wikidata.org/w/api.php");
          entUrl.searchParams.set("action", "wbgetentities");
          entUrl.searchParams.set("ids", top.id);
          entUrl.searchParams.set("props", "claims");
          entUrl.searchParams.set("format", "json");
          const entRes = await fetchImpl(entUrl.toString(), {
            headers: { accept: "application/json", "user-agent": UA },
            signal: AbortSignal.timeout(10_000),
          });
          if (entRes.ok) {
            const entJson = (await entRes.json()) as {
              entities?: Record<string, { claims?: { P856?: Array<{ mainsnak?: { datavalue?: { value?: string } } }> } }>;
            };
            officialWebsite =
              entJson.entities?.[top.id]?.claims?.P856?.[0]?.mainsnak?.datavalue?.value ?? null;
          }
        } catch {
          officialWebsite = null;
        }
        return {
          ok: true,
          raw: { kind: "wikidata", id: top.id },
          normalized: {
            fields: {
              id: raw(top.id),
              title: raw(top.label ?? q),
              description: raw(top.description ?? null),
              url: raw(top.concepturi ?? `https://www.wikidata.org/wiki/${top.id}`),
              officialWebsite: raw(officialWebsite),
              matches: raw(
                hits.map((h) => ({
                  id: h.id ?? null,
                  title: h.label ?? null,
                  description: h.description ?? null,
                  url: h.concepturi ?? null,
                })),
              ),
              source: raw("Wikidata"),
              attribution: raw("Wikidata, CC0."),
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
          message: error instanceof Error ? error.message : "wikidata_failed",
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
