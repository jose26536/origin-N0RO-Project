import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, nowIso, normalizeDomain, recordHash } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Bounded Wikidata CC0 discovery of businesses with an official website
 * that are not listed on a stock exchange. Not a bulk registry dump.
 */
export async function fetchWikidataPrivateCompanies(opts?: {
  fetchImpl?: FetchLike;
  limit?: number;
}): Promise<{ records: SourceRecord[]; costUsd: number }> {
  assertAcquirable("wikidata", "official_website");
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const limit = Math.min(50, Math.max(1, opts?.limit ?? 25));
  const sparql = `
SELECT ?item ?itemLabel ?website ?countryCode WHERE {
  ?item wdt:P31/wdt:P279* wd:Q4830453 .
  ?item wdt:P856 ?website .
  FILTER NOT EXISTS { ?item wdt:P414 ?exchange }
  OPTIONAL { ?item wdt:P17 ?country . ?country wdt:P297 ?countryCode }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT ${limit}`.trim();
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
  const res = await fetchImpl(url, {
    headers: { accept: "application/sparql-results+json", "user-agent": OWNED_UA },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`wikidata_sparql_http_${res.status}`);
  const json = (await res.json()) as {
    results?: {
      bindings?: Array<{
        item?: { value?: string };
        itemLabel?: { value?: string };
        website?: { value?: string };
        countryCode?: { value?: string };
      }>;
    };
  };
  const observedAt = nowIso();
  const records: SourceRecord[] = [];
  for (const row of json.results?.bindings ?? []) {
    const qid = String(row.item?.value ?? "").replace("http://www.wikidata.org/entity/", "");
    const name = String(row.itemLabel?.value ?? "").trim();
    const website = String(row.website?.value ?? "").trim();
    const domain = normalizeDomain(website);
    if (!qid || !name || !domain) continue;
    if (/^Q\d+$/.test(name)) continue;
    const identifiers: Record<string, string> = { wikidata: qid, domain };
    records.push({
      sourceId: "wikidata",
      externalId: qid,
      name,
      legalName: name,
      domain,
      website,
      country: row.countryCode?.value ?? null,
      industry: null,
      identifiers,
      publicProfiles: [`https://www.wikidata.org/wiki/${qid}`],
      observedAt,
      raw: { qid, website, note: "Wikidata CC0 business with official website; not exchange-listed." },
      costUsd: 0,
      contentHash: recordHash({ sourceId: "wikidata", externalId: qid, name, domain, identifiers }),
    });
  }
  return { records, costUsd: 0 };
}
