import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, nowIso, normalizeDomain, recordHash } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Bounded CC0 Wikidata discovery. Not a SPARQL dump and not a registry crawl.
 * Candidate QIDs are fetched via wbgetentities and kept only when an official
 * website (P856) exists and no stock-exchange listing (P414) is present.
 */
export const WIKIDATA_PRIVATE_CANDIDATE_QIDS = [
  "Q1421432", // SpaceX
  "Q217082", // OpenAI
  "Q117349755", // Anthropic
  "Q1383755", // Stripe
  "Q22907849", // Discord
  "Q30078365", // Canva
  "Q29025512", // Databricks
  "Q28290179", // Figma
  "Q55624703", // Notion
  "Q15177917", // ByteDance
  "Q108941183", // Hugging Face
  "Q105077092", // Vercel
  "Q65050787", // Anduril
  "Q96379780", // Scale AI
  "Q112959137", // Midjourney
  "Q16927854", // GitLab Inc. — skipped if P414 present
  "Q478214", // Palantir — skipped if listed
  "Q37156", // IBM — skipped if listed
] as const;

const COUNTRY_BY_QID: Record<string, string> = {
  Q30: "US",
  Q145: "GB",
  Q183: "DE",
  Q142: "FR",
  Q16: "CA",
  Q408: "AU",
  Q148: "CN",
  Q17: "JP",
  Q884: "KR",
  Q55: "NL",
  Q39: "CH",
  Q668: "IN",
  Q29: "ES",
  Q38: "IT",
};

type WikidataEntity = {
  id?: string;
  labels?: { en?: { value?: string } };
  claims?: Record<
    string,
    Array<{
      mainsnak?: {
        datavalue?: {
          value?: string | { id?: string };
        };
      };
    }>
  >;
};

function claimValues(entity: WikidataEntity, prop: string): Array<string | { id?: string }> {
  const rows = entity.claims?.[prop] ?? [];
  const out: Array<string | { id?: string }> = [];
  for (const row of rows) {
    const value = row.mainsnak?.datavalue?.value;
    if (value) out.push(value);
  }
  return out;
}

export async function fetchWikidataPrivateCompanies(opts?: {
  fetchImpl?: FetchLike;
  limit?: number;
}): Promise<{ records: SourceRecord[]; costUsd: number }> {
  assertAcquirable("wikidata", "official_website");
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const limit = Math.min(50, Math.max(1, opts?.limit ?? 25));
  const ids = WIKIDATA_PRIVATE_CANDIDATE_QIDS.slice(0, limit);
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=labels|claims&languages=en&format=json`;
  const res = await fetchImpl(url, {
    headers: { accept: "application/json", "user-agent": OWNED_UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`wikidata_wbgetentities_http_${res.status}`);
  const json = (await res.json()) as { entities?: Record<string, WikidataEntity> };
  const observedAt = nowIso();
  const records: SourceRecord[] = [];
  for (const qid of ids) {
    const entity = json.entities?.[qid];
    if (!entity) continue;
    if (claimValues(entity, "P414").length > 0) continue;
    const name = String(entity.labels?.en?.value ?? "").trim();
    const websiteRaw = claimValues(entity, "P856").find((v) => typeof v === "string");
    const website = typeof websiteRaw === "string" ? websiteRaw.trim() : "";
    const domain = normalizeDomain(website);
    if (!name || !domain || /^Q\d+$/.test(name)) continue;
    const countryClaim = claimValues(entity, "P17").find((v) => typeof v === "object" && v && "id" in v);
    const countryQid = countryClaim && typeof countryClaim === "object" ? String(countryClaim.id ?? "") : "";
    const country = COUNTRY_BY_QID[countryQid] ?? null;
    const identifiers: Record<string, string> = { wikidata: qid, domain };
    records.push({
      sourceId: "wikidata",
      externalId: qid,
      name,
      legalName: name,
      domain,
      website,
      country,
      industry: null,
      identifiers,
      publicProfiles: [`https://www.wikidata.org/wiki/${qid}`],
      observedAt,
      raw: {
        qid,
        website,
        note: "Wikidata CC0 wbgetentities; official website present; no P414 exchange listing.",
      },
      costUsd: 0,
      contentHash: recordHash({ sourceId: "wikidata", externalId: qid, name, domain, identifiers }),
    });
  }
  return { records, costUsd: 0 };
}
