import { redactSecrets } from "../secrets";
import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, RateGate, nowIso, recordHash, slugName } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type SecTicker = { cik: string; ticker: string; title: string };

export async function fetchSecCompanyTickers(opts?: {
  fetchImpl?: FetchLike;
  limit?: number;
  offset?: number;
}): Promise<{ records: SourceRecord[]; fetched: number; costUsd: number }> {
  assertAcquirable("sec-edgar", "company_tickers");
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const res = await fetchImpl("https://www.sec.gov/files/company_tickers.json", {
    headers: { "user-agent": OWNED_UA, accept: "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    throw new Error(`sec_tickers_http_${res.status}`);
  }
  const json = (await res.json()) as Record<string, { cik_str?: number; ticker?: string; title?: string }>;
  const rows = Object.values(json)
    .map((row) => ({
      cik: String(row.cik_str ?? "").padStart(10, "0"),
      ticker: String(row.ticker ?? "").trim().toUpperCase(),
      title: String(row.title ?? "").trim(),
    }))
    .filter((row) => row.cik && row.title);
  const offset = Math.max(0, opts?.offset ?? 0);
  const limit = opts?.limit ?? rows.length;
  const slice = rows.slice(offset, offset + limit);
  const observedAt = nowIso();
  const records: SourceRecord[] = slice.map((row) => {
    const identifiers: Record<string, string> = { cik: row.cik };
    if (row.ticker) identifiers.ticker = row.ticker;
    return {
      sourceId: "sec-edgar",
      externalId: row.cik,
      name: row.title,
      legalName: row.title,
      country: "US",
      industry: "public_issuer",
      identifiers,
      observedAt,
      raw: { cik: row.cik, ticker: row.ticker, title: row.title },
      costUsd: 0,
      contentHash: recordHash({
        sourceId: "sec-edgar",
        externalId: row.cik,
        name: row.title,
        identifiers,
      }),
    };
  });
  return { records, fetched: rows.length, costUsd: 0 };
}

export async function fetchSecSubmissionProfile(opts: {
  cik: string;
  fetchImpl?: FetchLike;
  gate?: RateGate;
}): Promise<{ website: string | null; sic: string | null; sicDescription: string | null; name: string | null }> {
  assertAcquirable("sec-edgar", "submissions_json");
  const fetchImpl = opts.fetchImpl ?? fetch;
  await (opts.gate ?? new RateGate(200)).take();
  const cik = opts.cik.replace(/\D/g, "").padStart(10, "0");
  const res = await fetchImpl(`https://data.sec.gov/submissions/CIK${cik}.json`, {
    headers: { "user-agent": OWNED_UA, accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { website: null, sic: null, sicDescription: null, name: null };
  const json = (await res.json()) as {
    website?: string;
    name?: string;
    sic?: string | number;
    sicDescription?: string;
  };
  const website = typeof json.website === "string" ? json.website.trim() : "";
  return {
    website: website || null,
    sic: json.sic != null ? String(json.sic).padStart(4, "0") : null,
    sicDescription: typeof json.sicDescription === "string" ? json.sicDescription : null,
    name: typeof json.name === "string" ? json.name : null,
  };
}

export async function fetchSecSubmissionWebsite(opts: {
  cik: string;
  fetchImpl?: FetchLike;
  gate?: RateGate;
}): Promise<string | null> {
  const profile = await fetchSecSubmissionProfile(opts);
  return profile.website;
}

export function parseSecTickersFixture(json: unknown, limit = 100): SourceRecord[] {
  assertAcquirable("sec-edgar", "company_tickers");
  const obj = json as Record<string, { cik_str?: number; ticker?: string; title?: string }>;
  return Object.values(obj)
    .slice(0, limit)
    .map((row) => {
      const cik = String(row.cik_str ?? "").padStart(10, "0");
      const title = String(row.title ?? "").trim();
      const ticker = String(row.ticker ?? "").trim().toUpperCase();
      const identifiers: Record<string, string> = { cik };
      if (ticker) identifiers.ticker = ticker;
      return {
        sourceId: "sec-edgar",
        externalId: cik,
        name: title,
        legalName: title,
        country: "US",
        industry: "public_issuer",
        identifiers,
        observedAt: nowIso(),
        raw: { cik, ticker, title },
        costUsd: 0,
        contentHash: recordHash({ sourceId: "sec-edgar", externalId: cik, name: title, identifiers }),
      };
    })
    .filter((r) => r.name);
}

void slugName;
void redactSecrets;
