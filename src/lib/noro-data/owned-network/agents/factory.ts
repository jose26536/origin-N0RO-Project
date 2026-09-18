import { fetchCommonCrawlCdx } from "../common-crawl";
import { getOwnedCorpus, resetOwnedCorpus, type OwnedCorpus } from "../corpus";
import { fetchOpenAlexInstitutions } from "../openalex";
import { fetchHomepageMetadata } from "../noro-web";
import { fetchSecCompanyTickers, fetchSecSubmissionProfile } from "../sec-edgar";
import { fetchWikidataPrivateCompanies } from "../wikidata-private";
import { complete, createJob, checkpoint, fail, assertWithinCeiling } from "../jobs";
import { assertAcquirable } from "../sources";
import { RateGate, normalizeDomain } from "../util";
import { applyClassification } from "./classify";
import { clusterDuplicates } from "./dedup";
import { emitGraphEdges } from "./graph";
import { refreshHistory } from "./history";
import { getOrchestrator, recordProviderCall, runAgent } from "./orchestrator";
import { assessQuality } from "./quality";
import { structureCompany } from "./structure";
import { resetKnowledgeStore, type KnowledgeStore } from "../../intelligence";
import type { OwnedReport } from "../types";

export type FactoryOpts = {
  secLimit?: number;
  secOffset?: number;
  secWebsiteLimit?: number;
  openAlexPages?: number;
  openAlexPerPage?: number;
  openAlexCursor?: string;
  domainEnrichment?: number;
  webMetadata?: number;
  privateCompanies?: number;
  corpus?: OwnedCorpus;
  knowledge?: KnowledgeStore;
  fetchImpl?: typeof fetch;
  reset?: boolean;
};

export async function runDataFactory(opts: FactoryOpts = {}): Promise<{
  report: OwnedReport;
  sampleIds: string[];
  jobs: string[];
  errors: string[];
  orchestrator: ReturnType<ReturnType<typeof getOrchestrator>["snapshot"]>;
}> {
  const errors: string[] = [];
  const knowledge = opts.reset ? resetKnowledgeStore() : opts.knowledge;
  const corpus = opts.reset ? resetOwnedCorpus(knowledge) : (opts.corpus ?? getOwnedCorpus());
  const jobs: string[] = [];
  const fetchImpl = opts.fetchImpl;
  const orch = getOrchestrator();

  const secLimit = opts.secLimit ?? 80;
  await runAgent({
    agentType: "sec_edgar",
    objective: "Acquire permitted SEC public issuers",
    source: "sec-edgar",
    input: { limit: secLimit, offset: opts.secOffset ?? 0 },
    fn: async () => {
      assertAcquirable("sec-edgar", "company_tickers");
      const job = createJob("sec-edgar", secLimit);
      job.status = "running";
      try {
        const sec = await fetchSecCompanyTickers({
          fetchImpl,
          limit: secLimit,
          offset: opts.secOffset,
        });
        recordProviderCall(0);
        checkpoint(job, { fetched: sec.fetched, cursor: String((opts.secOffset ?? 0) + sec.records.length) });
        for (const rec of sec.records) {
          assertWithinCeiling(job);
          corpus.ingest(rec);
          job.accepted += 1;
        }
        complete(job, { fetched: sec.fetched, accepted: sec.records.length });
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        return { fetched: sec.fetched, accepted: sec.records.length, cursor: job.cursor };
      } catch (error) {
        fail(job, error instanceof Error ? error.message : "sec_failed");
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        throw error;
      }
    },
  }).then(({ run }) => {
    if (run.errors.length) errors.push(...run.errors);
  });

  const oaPages = opts.openAlexPages ?? 1;
  await runAgent({
    agentType: "openalex",
    objective: "Acquire permitted OpenAlex institutions",
    source: "openalex",
    input: { pages: oaPages },
    fn: async () => {
      assertAcquirable("openalex", "institutions");
      const job = createJob("openalex", oaPages * (opts.openAlexPerPage ?? 50));
      job.status = "running";
      try {
        const oa = await fetchOpenAlexInstitutions({
          fetchImpl,
          pages: oaPages,
          perPage: opts.openAlexPerPage ?? 50,
          cursor: opts.openAlexCursor,
        });
        recordProviderCall(0);
        checkpoint(job, { cursor: oa.nextCursor ?? "done", fetched: oa.records.length });
        for (const rec of oa.records) {
          assertWithinCeiling(job);
          corpus.ingest(rec);
          job.accepted += 1;
        }
        complete(job, { fetched: oa.records.length, accepted: oa.records.length });
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        return { accepted: oa.records.length, nextCursor: oa.nextCursor };
      } catch (error) {
        fail(job, error instanceof Error ? error.message : "openalex_failed");
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        throw error;
      }
    },
  }).then(({ run }) => {
    if (run.errors.length) errors.push(...run.errors);
  });

  const issuers = corpus.listCompanies().filter((c) => c.identifiers.cik && (!c.domain || !c.identifiers.sic)).slice(0, opts.secWebsiteLimit ?? 8);
  await runAgent({
    agentType: "company_website",
    objective: "Join official websites and SIC from SEC submissions for known issuers",
    source: "sec-edgar",
    input: { count: issuers.length },
    fn: async () => {
      assertAcquirable("sec-edgar", "submissions_json");
      const gate = new RateGate(200);
      let accepted = 0;
      for (const company of issuers) {
        const profile = await fetchSecSubmissionProfile({ cik: company.identifiers.cik!, fetchImpl, gate });
        recordProviderCall(0);
        const website = profile.website;
        const domain = website ? normalizeDomain(website) : company.domain;
        if (!website && !profile.sic) continue;
        const rec = corpus.raw.find((r) => r.externalId === company.identifiers.cik || r.identifiers.cik === company.identifiers.cik);
        if (!rec) continue;
        corpus.ingest({
          ...rec,
          website: website ?? rec.website,
          domain: domain ?? rec.domain,
          identifiers: {
            ...company.identifiers,
            ...(profile.sic ? { sic: profile.sic } : {}),
            ...(profile.sicDescription ? { sicDescription: profile.sicDescription } : {}),
          },
          observedAt: new Date().toISOString(),
          contentHash: `${rec.contentHash}:site`,
        });
        accepted += 1;
      }
      return { accepted };
    },
  });

  await runAgent({
    agentType: "private_discovery",
    objective: "Bounded Wikidata CC0 private companies with official websites. Not a bulk registry buy.",
    source: "wikidata",
    fn: async () => {
      const limit = opts.privateCompanies ?? (fetchImpl ? 0 : 20);
      if (limit <= 0) return { accepted: 0 };
      const job = createJob("wikidata", limit);
      job.status = "running";
      try {
        const wd = await fetchWikidataPrivateCompanies({ fetchImpl, limit });
        recordProviderCall(0);
        for (const rec of wd.records) {
          assertWithinCeiling(job);
          corpus.ingest(rec);
          job.accepted += 1;
        }
        complete(job, { fetched: wd.records.length, accepted: wd.records.length });
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        return { accepted: wd.records.length };
      } catch (error) {
        fail(job, error instanceof Error ? error.message : "wikidata_private_failed");
        corpus.jobs.set(job.id, job);
        jobs.push(job.id);
        throw error;
      }
    },
  }).then(({ run }) => {
    if (run.errors.length) errors.push(...run.errors);
  });

  const withDomain = corpus.listCompanies().filter((c) => c.domain).slice(0, opts.domainEnrichment ?? 8);
  await runAgent({
    agentType: "common_crawl",
    objective: "CDX metadata for known company domains",
    source: "common-crawl",
    input: { domains: withDomain.map((c) => c.domain) },
    fn: async () => {
      const job = createJob("common-crawl", withDomain.length);
      job.status = "running";
      const ccGate = new RateGate(300);
      for (const company of withDomain) {
        try {
          const cc = await fetchCommonCrawlCdx({ domain: company.domain!, fetchImpl, gate: ccGate, limit: 3 });
          recordProviderCall(0);
          for (const rec of cc.records) corpus.ingest(rec);
          job.fetched += 1;
          job.accepted += cc.records.length;
          checkpoint(job, { cursor: company.domain ?? "" });
        } catch (error) {
          job.rejected += 1;
          job.error = error instanceof Error ? error.message : "cc_failed";
        }
      }
      complete(job);
      corpus.jobs.set(job.id, job);
      jobs.push(job.id);
      return { accepted: job.accepted, rejected: job.rejected };
    },
  }).then(({ run }) => {
    if (run.errors.length) errors.push(...run.errors);
  });

  await runAgent({
    agentType: "company_website",
    objective: "Homepage metadata for known domains",
    source: "noro-fetch",
    fn: async () => {
      const webN = opts.webMetadata ?? 5;
      const job = createJob("noro-fetch", webN);
      job.status = "running";
      const webGate = new RateGate(400);
      for (const company of withDomain.slice(0, webN)) {
        try {
          const rec = await fetchHomepageMetadata({ domain: company.domain!, fetchImpl, gate: webGate, skipDns: Boolean(fetchImpl) });
          if (rec) {
            corpus.ingest(rec);
            job.accepted += 1;
          } else job.rejected += 1;
          job.fetched += 1;
          recordProviderCall(rec?.costUsd ?? 0);
        } catch {
          job.rejected += 1;
        }
      }
      complete(job);
      corpus.jobs.set(job.id, job);
      jobs.push(job.id);
      return { accepted: job.accepted };
    },
  });

  await runAgent({
    agentType: "structuring",
    objective: "Typed fields from permitted observations",
    source: "noro-store",
    fn: () => {
      const structured = corpus.listCompanies().slice(0, 50).map(structureCompany);
      return { structured: structured.length };
    },
  });

  await runAgent({
    agentType: "classification",
    objective: "Rule-based taxonomy. No unsupported facts.",
    source: "noro-store",
    fn: () => {
      let n = 0;
      for (const company of corpus.listCompanies()) {
        applyClassification(company);
        n += 1;
      }
      return { classified: n, version: "noro-class/rules/2026-09-18" };
    },
  });

  await runAgent({
    agentType: "deduplication",
    objective: "Canonical clusters from strong identifiers",
    source: "noro-store",
    fn: () => {
      const clusters = clusterDuplicates(corpus.listCompanies());
      const dups = [...clusters.values()].filter((ids) => ids.length > 1).length;
      return { clusters: clusters.size, duplicateClusters: dups };
    },
  });

  await runAgent({
    agentType: "entity_resolution",
    objective: "Review matches. Never silent-merge ambiguous entities.",
    source: "noro-store",
    fn: () => {
      const possible = corpus.matches.filter((m) => m.decision === "POSSIBLE_MATCH" || m.decision === "CONFLICT");
      return {
        possibleMatches: possible.filter((m) => m.decision === "POSSIBLE_MATCH").length,
        conflicts: possible.filter((m) => m.decision === "CONFLICT").length,
        autoMerged: corpus.matches.filter((m) => m.decision === "MATCHED" && m.confidence >= 0.95).length,
      };
    },
  });

  await runAgent({
    agentType: "quality",
    objective: "Score completeness, freshness, provenance",
    source: "noro-store",
    fn: () => {
      let low = 0;
      for (const company of corpus.listCompanies()) {
        const q = assessQuality(company);
        if (q.score < 0.5) low += 1;
      }
      return { scored: corpus.listCompanies().length, lowQuality: low };
    },
  });

  await runAgent({
    agentType: "graph",
    objective: "Provenanced OPERATES_IN and ABOUT edges",
    source: "noro-store",
    fn: () => {
      for (const company of corpus.listCompanies()) emitGraphEdges(corpus.knowledge, company);
      return { entities: corpus.knowledge.entities.size, relationships: corpus.knowledge.relationships.length };
    },
  });

  await runAgent({
    agentType: "history",
    objective: "Append-only snapshots and evidence-backed signals",
    source: "noro-store",
    fn: () => {
      for (const company of corpus.listCompanies()) refreshHistory(corpus.knowledge, company);
      return {
        snapshots: corpus.knowledge.snapshots.length,
        changes: corpus.knowledge.changes.length,
        signals: corpus.knowledge.signals.length,
      };
    },
  });

  const report = corpus.report();
  const sampleIds = corpus
    .listCompanies()
    .filter((c) => c.sourceCount >= 2 || c.identifiers.cik)
    .slice(0, 12)
    .map((c) => c.id);
  return { report, sampleIds, jobs, errors, orchestrator: orch.snapshot() };
}
