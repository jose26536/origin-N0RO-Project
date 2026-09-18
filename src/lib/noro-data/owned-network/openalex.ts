import { redactSecrets } from "../secrets";
import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, RateGate, nowIso, normalizeDomain, recordHash } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function openAlexUrl(pathAndQuery: string, env: NodeJS.ProcessEnv = process.env): string {
  const url = new URL(`https://api.openalex.org${pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`}`);
  const key = env.OPENALEX_API_KEY?.trim();
  if (key) url.searchParams.set("api_key", key);
  if (!url.searchParams.get("mailto")) url.searchParams.set("mailto", "data@n0ro.com");
  return url.toString();
}

export function openAlexConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.OPENALEX_API_KEY?.trim());
}

type Institution = {
  id?: string;
  display_name?: string;
  country_code?: string | null;
  type?: string | null;
  homepage_url?: string | null;
  ids?: { ror?: string | null; wikidata?: string | null };
};

export async function fetchOpenAlexInstitutions(opts?: {
  fetchImpl?: FetchLike;
  pages?: number;
  perPage?: number;
  cursor?: string;
  env?: NodeJS.ProcessEnv;
  gate?: RateGate;
}): Promise<{ records: SourceRecord[]; nextCursor: string | null; costUsd: number }> {
  assertAcquirable("openalex", "institutions");
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const gate = opts?.gate ?? new RateGate(120);
  const perPage = Math.min(200, Math.max(1, opts?.perPage ?? 50));
  const pages = Math.max(1, opts?.pages ?? 1);
  const records: SourceRecord[] = [];
  let cursor = opts?.cursor ?? "*";
  let nextCursor: string | null = cursor;
  for (let i = 0; i < pages; i += 1) {
    await gate.take();
    const path = `/institutions?per-page=${perPage}&cursor=${encodeURIComponent(cursor)}`;
    const url = openAlexUrl(path, opts?.env);
    const res = await fetchImpl(url, {
      headers: { "user-agent": OWNED_UA, accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(redactSecrets(`openalex_http_${res.status}`));
    }
    const json = (await res.json()) as {
      results?: Institution[];
      meta?: { next_cursor?: string | null };
    };
    const observedAt = nowIso();
    for (const row of json.results ?? []) {
      const externalId = String(row.id ?? "").replace("https://openalex.org/", "");
      const name = String(row.display_name ?? "").trim();
      if (!externalId || !name) continue;
      const domain = normalizeDomain(row.homepage_url ?? null);
      const identifiers: Record<string, string> = { openalex: externalId };
      if (row.ids?.ror) identifiers.ror = String(row.ids.ror);
      if (row.ids?.wikidata) identifiers.wikidata = String(row.ids.wikidata).replace("https://www.wikidata.org/wiki/", "");
      records.push({
        sourceId: "openalex",
        externalId,
        name,
        legalName: name,
        domain,
        website: row.homepage_url ?? null,
        country: row.country_code ?? null,
        industry: row.type ?? "research_institution",
        identifiers,
        publicProfiles: row.homepage_url ? [row.homepage_url] : [],
        observedAt,
        raw: {
          id: externalId,
          type: row.type ?? null,
          country_code: row.country_code ?? null,
          homepage_url: row.homepage_url ?? null,
        },
        costUsd: 0,
        contentHash: recordHash({ sourceId: "openalex", externalId, name, domain, identifiers }),
      });
    }
    nextCursor = json.meta?.next_cursor ?? null;
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return { records, nextCursor, costUsd: 0 };
}
