import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { SOURCE_LICENSES } from "./licensing";
import { buildSourceRegistry } from "./source-registry";
import {
  assertAcquirable,
  compareRecords,
  fetchOpenCorporatesBulk,
  proposeCanonicalId,
  resetOwnedCorpus,
  shouldAutoMerge,
} from "./owned-network";
import { parseSecTickersFixture } from "./owned-network/sec-edgar";
import { DEFAULT_CEILINGS, assertWithinCeiling, createJob, checkpoint } from "./owned-network/jobs";
import { classifyCompany } from "./owned-network/agents/classify";
import { askNoro } from "./owned-network/agents/ask";
import { resetOrchestrator } from "./owned-network/agents/orchestrator";
import { resetKnowledgeStore } from "./intelligence";
import { fetchSecCompanyTickers } from "./owned-network/sec-edgar";
import { fetchOpenAlexInstitutions, openAlexConfigured } from "./owned-network/openalex";
import { runDataFactory } from "./owned-network/agents/factory";

describe("owned source policy", () => {
  it("blocks RED OpenCorporates bulk and unknown/unpermitted YELLOW behavior", async () => {
    assert.equal(SOURCE_LICENSES.opencorporates.classification, "RED");
    assert.equal(SOURCE_LICENSES["sec-edgar"].classification, "GREEN");
    assert.equal(SOURCE_LICENSES.openalex.classification, "GREEN");
    assert.equal(SOURCE_LICENSES["common-crawl"].classification, "YELLOW");
    assert.equal(SOURCE_LICENSES["common-crawl"].redistributionPermitted, false);
    await assert.rejects(() => fetchOpenCorporatesBulk(), /source_blocked:opencorporates:RED/);
    assert.throws(() => assertAcquirable("common-crawl", "warc_body_dump"), /behavior_not_permitted/);
    const registry = buildSourceRegistry({});
    assert.equal(registry.find((r) => r.source === "sec-edgar")?.historicalTrackingAllowed, true);
    assert.equal(registry.find((r) => r.source === "opencorporates")?.commercialUseStatus, "not_cleared");
  });
});

describe("entity resolution", () => {
  it("auto-merges strong identifiers and never silent-merges ambiguous names", () => {
    const left = {
      sourceId: "sec-edgar",
      externalId: "320193",
      name: "Apple Inc.",
      domain: "apple.com",
      country: "US",
      identifiers: { cik: "0000320193", ticker: "AAPL" },
      observedAt: new Date().toISOString(),
      raw: {},
      costUsd: 0,
      contentHash: "a",
    };
    const same = { ...left, sourceId: "noro-fetch", externalId: "apple.com", contentHash: "b" };
    const conflict = {
      ...left,
      sourceId: "openalex",
      externalId: "I9",
      domain: "apple.example.edu",
      identifiers: { openalex: "I9" },
    };
    const possible = {
      ...left,
      sourceId: "openalex",
      externalId: "I1",
      domain: null,
      identifiers: { openalex: "I1" },
    };
    const matched = compareRecords(left, same);
    assert.equal(matched.decision, "MATCHED");
    assert.equal(shouldAutoMerge(matched), true);
    const clash = compareRecords(left, conflict);
    assert.equal(clash.decision, "CONFLICT");
    assert.equal(shouldAutoMerge(clash), false);
    const maybe = compareRecords({ ...left, domain: null }, possible);
    assert.equal(maybe.decision, "POSSIBLE_MATCH");
    assert.equal(shouldAutoMerge(maybe), false);
    const clashCik = compareRecords(
      { ...left, identifiers: { cik: "0000320193", ticker: "AAPL" } },
      { ...left, sourceId: "sec-edgar", externalId: "000123", identifiers: { cik: "0000000123", ticker: "AAPL" }, domain: null },
    );
    assert.equal(clashCik.decision, "CONFLICT");
    assert.equal(shouldAutoMerge(clashCik), false);
  });
});

describe("jobs and ceilings", () => {
  it("checkpoints and refuses work past the ceiling", () => {
    const job = createJob("sec-edgar", 1);
    checkpoint(job, { accepted: 0, cursor: "10" });
    assert.equal(job.status, "checkpointed");
    job.accepted = 1;
    assert.throws(() => assertWithinCeiling(job), /job_ceiling/);
    assert.ok(DEFAULT_CEILINGS.maxCostUsd <= 5);
  });
});

describe("owned corpus + Ask NORO", () => {
  beforeEach(() => {
    resetKnowledgeStore();
    resetOwnedCorpus();
    resetOrchestrator();
  });

  it("canonicalizes fixture issuers and answers a multi-constraint Ask NORO query from the store", async () => {
    const corpus = resetOwnedCorpus();
    const records = parseSecTickersFixture(
      {
        "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
        "1": { cik_str: 789019, ticker: "MSFT", title: "MICROSOFT CORP" },
        "2": { cik_str: 1018724, ticker: "AMZN", title: "AMAZON COM INC" },
      },
      10,
    );
    for (const rec of records) corpus.ingest(rec);
    corpus.ingest({
      sourceId: "openalex",
      externalId: "I123",
      name: "Massachusetts Institute of Technology",
      domain: "mit.edu",
      website: "https://www.mit.edu",
      country: "US",
      industry: "education",
      identifiers: { openalex: "I123" },
      observedAt: new Date().toISOString(),
      raw: {},
      costUsd: 0,
      contentHash: "mit1",
    });
    corpus.ingest({
      sourceId: "common-crawl",
      externalId: "mit.edu:1",
      name: "mit.edu",
      domain: "mit.edu",
      website: "https://mit.edu",
      identifiers: { domain: "mit.edu" },
      observedAt: new Date().toISOString(),
      raw: { note: "CDX metadata only" },
      costUsd: 0,
      contentHash: "mitcc",
    });
    for (const company of corpus.listCompanies()) {
      classifyCompany(company);
    }
    const report = corpus.report();
    assert.equal(report.canonicalCompanies, 4);
    assert.ok(report.multiSourceCompanies >= 1);
    assert.ok(report.publicCompanies >= 3);
    assert.ok(report.researchInstitutions >= 1);
    const apple = corpus.listCompanies().find((c) => c.identifiers.ticker === "AAPL");
    assert.equal(apple?.id, "company:own:sec:320193");
    assert.equal(apple?.companyClass, "public_issuer");

    const asked = await askNoro({
      sessionId: "test-ask",
      text: "Find public issuers in the United States",
      product: "intelligence",
    });
    assert.equal(asked.inventedRows, false);
    assert.ok(asked.results.length >= 3);
    assert.ok(asked.results.every((r) => r.companyClass === "public_issuer" && r.country === "US"));
    assert.ok(asked.results.some((r) => r.id === "company:own:sec:320193"));

    const refined = await askNoro({
      sessionId: "test-ask",
      text: "Only those with a ticker",
      refine: true,
      product: "intelligence",
    });
    assert.ok(refined.results.every((r) => r.sources.includes("sec-edgar")));
    assert.equal(refined.interpreted.filters.tickerRequired, true);
  });
});

describe("live permitted sources", () => {
  it("fetches real SEC company tickers", { timeout: 60_000 }, async () => {
    const sec = await fetchSecCompanyTickers({ limit: 25 });
    assert.ok(sec.records.length >= 20, "SEC returned too few issuers");
    assert.ok(sec.records[0]?.identifiers.cik);
    assert.equal(sec.records[0]?.country, "US");
  });

  it("fetches real OpenAlex institutions when configured", { timeout: 60_000 }, async () => {
    if (!openAlexConfigured()) return;
    const oa = await fetchOpenAlexInstitutions({ pages: 1, perPage: 20 });
    assert.ok(oa.records.length >= 5, "OpenAlex returned too few institutions");
    assert.ok(oa.records[0]?.identifiers.openalex);
  });
});

describe("data factory resume", () => {
  it("does not duplicate canonical companies when the same fixture is ingested twice", () => {
    const knowledge = resetKnowledgeStore();
    const corpus = resetOwnedCorpus(knowledge);
    const records = parseSecTickersFixture(
      { "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." } },
      1,
    );
    corpus.ingest(records[0]!);
    corpus.ingest(records[0]!);
    assert.equal(corpus.listCompanies().length, 1);
    assert.ok(corpus.report().duplicatesRemoved >= 1);
  });
});

void runDataFactory;
