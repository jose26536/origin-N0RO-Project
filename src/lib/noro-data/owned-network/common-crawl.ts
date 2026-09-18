import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, RateGate, nowIso, normalizeDomain, recordHash } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type CdxHit = {
  url: string;
  timestamp: string;
  status: string;
  mime: string;
  digest: string;
};

export async function latestCrawlId(fetchImpl: FetchLike = fetch): Promise<string> {
  const res = await fetchImpl("https://index.commoncrawl.org/collinfo.json", {
    headers: { "user-agent": OWNED_UA, accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`cc_collinfo_http_${res.status}`);
  const rows = (await res.json()) as Array<{ id?: string; "cdx-api"?: string }>;
  const latest = rows.find((r) => typeof r.id === "string" && r.id.startsWith("CC-MAIN-"));
  if (!latest?.id) throw new Error("cc_no_index");
  return latest.id;
}

export async function fetchCommonCrawlCdx(opts: {
  domain: string;
  fetchImpl?: FetchLike;
  crawlId?: string;
  limit?: number;
  gate?: RateGate;
}): Promise<{ hits: CdxHit[]; records: SourceRecord[]; costUsd: number }> {
  assertAcquirable("common-crawl", "cdx_metadata_for_known_domain");
  const domain = normalizeDomain(opts.domain);
  if (!domain) return { hits: [], records: [], costUsd: 0 };
  const fetchImpl = opts.fetchImpl ?? fetch;
  await (opts.gate ?? new RateGate(250)).take();
  const crawlId = opts.crawlId ?? (await latestCrawlId(fetchImpl));
  const url = `https://index.commoncrawl.org/${crawlId}-index?url=${encodeURIComponent(domain)}/*&output=json&limit=${opts.limit ?? 5}&filter=status:200`;
  const res = await fetchImpl(url, {
    headers: { "user-agent": OWNED_UA, accept: "text/plain" },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    return { hits: [], records: [], costUsd: 0 };
  }
  const text = await res.text();
  const hits: CdxHit[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line) as Record<string, string>;
      hits.push({
        url: row.url ?? row.urlkey ?? "",
        timestamp: row.timestamp ?? "",
        status: row.status ?? "",
        mime: row.mime ?? "",
        digest: row.digest ?? "",
      });
    } catch {
      /* skip malformed CDX line */
    }
  }
  const observedAt = nowIso();
  const records: SourceRecord[] = hits.slice(0, 1).map((hit) => ({
    sourceId: "common-crawl",
    externalId: `${domain}:${hit.timestamp || "capture"}`,
    name: domain,
    domain,
    website: `https://${domain}`,
    identifiers: { domain, cc_digest: hit.digest || "none" },
    observedAt,
    raw: { ...hit, crawlId, note: "CDX metadata only. Page body not stored." },
    costUsd: 0,
    contentHash: recordHash({
      sourceId: "common-crawl",
      externalId: `${domain}:${hit.timestamp}`,
      name: domain,
      domain,
      identifiers: { domain },
    }),
  }));
  return { hits, records, costUsd: 0 };
}

export async function fetchOpenCorporatesBulk(): Promise<never> {
  assertAcquirable("opencorporates", "bulk_search");
  throw new Error("bulk_disabled:opencorporates");
}
