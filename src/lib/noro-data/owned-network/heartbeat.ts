import { fetchOpenAlexInstitutions } from "./openalex";
import { fetchSecCompanyTickers } from "./sec-edgar";
import { getOwnedCorpus } from "./corpus";
import { ensureOwnedCorpusReady } from "./persist";

export type GraphHeartbeat = {
  hydrated: number;
  ingested: number;
  multiSourceCompanies: number;
  canonicalCompanies: number;
  sources: string[];
  persisted: false;
  note: string;
};

/**
 * Bounded green-source heartbeat against the SAME canonical graph.
 * Fetches 1 SEC issuer + 1 OpenAlex institution and merges by cik/domain/name.
 * Does not create a second database and does not flush/replace the corpus.
 */
export async function heartbeatGreenSources(opts?: {
  fetchImpl?: typeof fetch;
}): Promise<GraphHeartbeat> {
  const hydrated = await ensureOwnedCorpusReady();
  const corpus = getOwnedCorpus();
  let ingested = 0;
  const sources: string[] = [];
  try {
    const sec = await fetchSecCompanyTickers({ fetchImpl: opts?.fetchImpl, limit: 1 });
    for (const record of sec.records.slice(0, 1)) {
      corpus.ingest(record);
      ingested += 1;
      sources.push("sec-edgar");
    }
  } catch {
    /* probe/heartbeat is best-effort; corpus stays as hydrated */
  }
  try {
    const openalex = await fetchOpenAlexInstitutions({
      fetchImpl: opts?.fetchImpl,
      pages: 1,
      perPage: 1,
    });
    for (const record of openalex.records.slice(0, 1)) {
      corpus.ingest(record);
      ingested += 1;
      sources.push("openalex");
    }
  } catch {
    /* best-effort */
  }
  const report = corpus.report();
  return {
    hydrated,
    ingested,
    multiSourceCompanies: report.multiSourceCompanies,
    canonicalCompanies: report.canonicalCompanies,
    sources: [...new Set(sources)],
    persisted: false,
    note: "In-memory merge only. Production rows were not replaced or deleted.",
  };
}
