import { OWNED_SOURCES } from "./owned-network/sources";
import type { OwnedReport } from "./owned-network/types";

export type PublicBucket = { key: string; count: number };

export type PublicCorpusMetrics = {
  canonicalCompanies: number;
  historicalSnapshots: number;
  changeEvents: number;
  signals: number;
  domains: number;
  publicCompanies: number;
  privateCompanies: number;
  researchInstitutions: number;
  multiSourceCompanies: number;
  domainCoverage: number;
  freshness: number;
  averageConfidence: number;
  averageSourceCount: number;
  countries: PublicBucket[];
  industries: PublicBucket[];
  sources: Array<{
    sourceId: string;
    sourceName: string;
    status: "GREEN" | "YELLOW" | "RED" | "UNKNOWN";
    dataClass: string;
    commercialUseAllowed: boolean;
    storageAllowed: boolean;
    records: number;
  }>;
};

function topBuckets(map: Map<string, number>, limit = 8): PublicBucket[] {
  return [...map.entries()]
    .filter(([key, count]) => key && count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

export async function loadPublicCorpusMetrics(): Promise<PublicCorpusMetrics> {
  const { ensureOwnedCorpusReady } = await import("./owned-network/persist");
  await ensureOwnedCorpusReady();
  const { getOwnedCorpus } = await import("./owned-network/corpus");
  const corpus = getOwnedCorpus();
  const report: OwnedReport = corpus.report();
  const countries = new Map<string, number>();
  const industries = new Map<string, number>();
  for (const company of corpus.listCompanies()) {
    const country = (company.country ?? "").trim().toUpperCase();
    if (country) countries.set(country, (countries.get(country) ?? 0) + 1);
    const industry = (company.classification?.industry ?? company.industry ?? "").trim();
    if (industry) industries.set(industry, (industries.get(industry) ?? 0) + 1);
  }
  return {
    canonicalCompanies: report.canonicalCompanies,
    historicalSnapshots: report.historicalSnapshots,
    changeEvents: report.changeEvents,
    signals: report.signals,
    domains: report.domains,
    publicCompanies: report.publicCompanies,
    privateCompanies: report.privateCompanies,
    researchInstitutions: report.researchInstitutions,
    multiSourceCompanies: report.multiSourceCompanies,
    domainCoverage: report.domainCoverage,
    freshness: report.freshness,
    averageConfidence: report.averageConfidence,
    averageSourceCount: report.averageSourceCount,
    countries: topBuckets(countries),
    industries: topBuckets(industries),
    sources: OWNED_SOURCES.map((source) => ({
      sourceId: source.sourceId,
      sourceName: source.sourceName,
      status: source.status,
      dataClass: source.dataClasses.join(", "),
      commercialUseAllowed: source.commercialUseAllowed,
      storageAllowed: source.storageAllowed,
      records: report.bySource[source.sourceId]?.accepted ?? 0,
    })),
  };
}
