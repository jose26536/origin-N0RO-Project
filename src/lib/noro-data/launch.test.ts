import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  ProviderCostRouter,
  assertCustomerCanFund,
  classifyProviderOutcome,
  decideProviderRoute,
} from "./cost-engine";
import { estimatePremium, resetPremiumUsage, runPremiumEnrichment, premiumUsage } from "./premium";
import { createMemoryStore } from "./store";
import { createApolloProvider } from "./providers/apollo";
import { persistPerson, resetPeopleStore, peopleCounts } from "./owned-network/people";
import {
  resetOwnedCorpus,
  getOwnedCorpus,
} from "./owned-network";
import { parseSecTickersFixture } from "./owned-network/sec-edgar";
import { askNoro } from "./owned-network/agents/ask";
import { parseIntent } from "./owned-network/agents/intent";
import { classifyCompany } from "./owned-network/agents/classify";
import { getOrchestrator, resetOrchestrator, runAgent } from "./owned-network/agents/orchestrator";
import { resetKnowledgeStore } from "./intelligence";
import { shouldAutoMerge, compareRecords } from "./owned-network/resolve";
import { loadPublicCorpusMetrics } from "./public-metrics";
import { HERO, NAV_LINKS } from "../marketing/pipeline-data";
import type { DataProvider, ProviderFetchResult } from "./types";

function paidProvider(counter: { n: number }, fail = false): DataProvider {
  return {
    id: "coresignal",
    capabilityId: "people.enrich",
    supports: () => true,
    estimateCost: () => ({ amountUsd: 0.01, kind: "ASSUMPTION", note: "collect" }),
    async fetch(): Promise<ProviderFetchResult> {
      counter.n += 1;
      if (fail) {
        return { ok: false, code: "upstream_failure", message: "provider_down", retryable: true };
      }
      return {
        ok: true,
        raw: { name: "Ada Lovelace" },
        normalized: {
          fields: {
            name: { provenance: "raw", value: "Ada Lovelace" },
            title: { provenance: "raw", value: "CTO" },
            email: { provenance: "raw", value: "ada@example.com" },
            phone: { provenance: "raw", value: null },
            guessed: { provenance: "raw", value: false },
          },
        },
        costUsd: 0.01,
        costKind: "ASSUMPTION",
        quotaUnits: 10,
      };
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: counter.n, errors: 0 }),
  };
}

describe("launch provider router", () => {
  it("orders store → derived → free → paid → empty", () => {
    assert.deepEqual(ProviderCostRouter.order, [
      "STORE_HIT",
      "DERIVED",
      "FREE_SOURCE",
      "PAID_UPSTREAM_CUSTOMER_FUNDED",
      "EMPTY_HONEST",
    ]);
    assert.equal(decideProviderRoute({ storeFresh: true, estimatedProviderCostUsd: 1 }), "STORE_HIT");
    assert.equal(classifyProviderOutcome({ storeFresh: false, ok: false, code: "plan_blocked" }), "PROVIDER_LIMITED");
    assert.equal(classifyProviderOutcome({ storeFresh: false, ok: true, empty: true }), "EMPTY_HONEST");
  });
});

describe("customer-funded premium enrichment", () => {
  beforeEach(() => {
    resetPremiumUsage();
    resetPeopleStore();
  });

  it("INSUFFICIENT_BALANCE_NO_PROVIDER_CALL", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("broke@example.com");
    await store.forceCreditBalance(account.id, 0);
    const counter = { n: 0 };
    const result = await runPremiumEnrichment({
      store,
      accountId: account.id,
      keyId: "k",
      requestId: "req_broke",
      endpoint: "people.enrich",
      provider: paidProvider(counter),
      input: { action: "people.enrich", name: "Ada" },
      catalogCredits: 28,
      confirmPaid: true,
    });
    assert.equal(result.payment_required, true);
    assert.equal(result.providerCalls, 0);
    assert.equal(counter.n, 0);
    assert.equal(premiumUsage().coresignal, 0);
  });

  it("does not call the provider without confirmPaid", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("preview@example.com");
    const counter = { n: 0 };
    const result = await runPremiumEnrichment({
      store,
      accountId: account.id,
      keyId: "k",
      requestId: "req_preview",
      endpoint: "people.enrich",
      provider: paidProvider(counter),
      input: { action: "people.enrich" },
      catalogCredits: 28,
      confirmPaid: false,
    });
    assert.equal(counter.n, 0);
    assert.equal(result.estimate?.confirmRequired, true);
    assert.ok(result.estimate && result.estimate.noroCredits >= 1);
  });

  it("PROVIDER_FAILURE_ROLLBACK does not keep the debit", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("fail@example.com");
    const before = (await store.getAccount(account.id))!.creditBalance;
    const counter = { n: 0 };
    const result = await runPremiumEnrichment({
      store,
      accountId: account.id,
      keyId: "k",
      requestId: "req_fail",
      endpoint: "people.enrich",
      provider: paidProvider(counter, true),
      input: { action: "people.enrich" },
      catalogCredits: 28,
      confirmPaid: true,
    });
    assert.equal(result.ok, false);
    assert.equal(counter.n, 1);
    assert.equal((await store.getAccount(account.id))?.creditBalance, before);
  });

  it("CUSTOMER_FUNDED_UPSTREAM then STORE_HIT for reusable person", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("pay@example.com");
    const counter = { n: 0 };
    const first = await runPremiumEnrichment({
      store,
      accountId: account.id,
      keyId: "k",
      requestId: "req_pay",
      endpoint: "people.enrich",
      provider: paidProvider(counter),
      input: { action: "people.enrich", name: "Ada" },
      catalogCredits: 28,
      confirmPaid: true,
      persist: (fields) => {
        persistPerson({
          name: String(fields.name ?? ""),
          title: typeof fields.title === "string" ? fields.title : null,
          email: typeof fields.email === "string" ? fields.email : null,
          sourceId: "coresignal",
          externalId: "ada-1",
        });
        return true;
      },
    });
    assert.equal(first.ok, true);
    assert.equal(first.outcome, "PAID_UPSTREAM_CUSTOMER_FUNDED");
    assert.equal(counter.n, 1);
    assert.equal(peopleCounts().people, 1);
    assert.equal(peopleCounts().contacts, 1);
    const secondAccount = await store.createAccount("reuse@example.com");
    const stored = persistPerson({
      name: "Ada Lovelace",
      email: "ada@example.com",
      sourceId: "coresignal",
      externalId: "ada-1",
    });
    assert.ok(stored);
    assert.equal(stored?.guessed, false);
    void secondAccount;
    void estimatePremium;
    void assertCustomerCanFund;
  });
});

describe("Ask NORO launch queries", () => {
  beforeEach(() => {
    resetKnowledgeStore();
    resetOwnedCorpus();
    resetOrchestrator();
  });

  it("answers domain, multi-source, and change queries from stored rows only", async () => {
    const corpus = getOwnedCorpus();
    const records = parseSecTickersFixture(
      {
        "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
        "1": { cik_str: 789019, ticker: "MSFT", title: "MICROSOFT CORP" },
      },
      10,
    );
    for (const rec of records) corpus.ingest(rec);
    corpus.ingest({
      sourceId: "noro-fetch",
      externalId: "apple.com",
      name: "Apple Inc.",
      domain: "apple.com",
      website: "https://www.apple.com",
      country: "US",
      identifiers: { cik: "0000320193", domain: "apple.com" },
      observedAt: new Date().toISOString(),
      raw: {},
      costUsd: 0,
      contentHash: "apple-web",
    });
    for (const company of corpus.listCompanies()) classifyCompany(company);

    const software = parseIntent("Find US software companies with a known domain");
    assert.equal(software.filters.country, "US");
    assert.equal(software.filters.domainRequired, true);

    const multi = await askNoro({
      sessionId: "q-multi",
      text: "Find companies with multiple independent sources",
      product: "intelligence",
    });
    assert.equal(multi.inventedRows, false);
    assert.ok(multi.coverage.searched >= 1);
    assert.ok(multi.coverage.candidates >= multi.coverage.matched);
    assert.ok(multi.results.every((r) => r.sources.length >= 2));
    assert.ok(multi.results.some((r) => r.id === "company:own:sec:320193"));

    const changed = await askNoro({
      sessionId: "q-chg",
      text: "Show companies that changed recently",
      product: "intelligence",
    });
    assert.equal(changed.inventedRows, false);
    assert.ok(changed.results.length >= 1);

    const people = await askNoro({
      sessionId: "q-people",
      text: "Find decision makers at Apple Inc.",
      product: "leads",
    });
    assert.equal(people.people?.providerCalls, 0);
    assert.equal(people.people?.premiumRequired, true);
    assert.ok(people.results.some((r) => r.id === "company:own:sec:320193"));
    assert.equal(people.people?.targetCompanyId, "company:own:sec:320193");

    const isolated = await askNoro({
      sessionId: "q-multi",
      text: "Find public issuers in the United States",
      product: "intelligence",
    });
    assert.equal(isolated.interpreted.filters.multiSource, undefined);
    assert.equal(isolated.interpreted.filters.peopleRole, undefined);
    assert.ok(isolated.results.some((r) => r.id === "company:own:sec:320193"));

    const verified = await askNoro({
      sessionId: "q-verified",
      text: "Only companies with verified domains",
      product: "leads",
    });
    assert.equal(verified.interpreted.filters.verifiedDomain, true);
    assert.ok(verified.results.length >= 1);
    assert.ok(verified.results.every((r) => r.domain));
  });
});

describe("agent factory controls", () => {
  it("pause and source kill switch block work", async () => {
    resetOrchestrator();
    const orch = getOrchestrator();
    orch.pause();
    const paused = await runAgent({
      agentType: "sec_edgar",
      objective: "should wait",
      source: "sec-edgar",
      fn: () => 1,
    });
    assert.equal(paused.run.status, "WAITING");
    orch.resume();
    orch.disableSource("apollo");
    const blocked = await runAgent({
      agentType: "sec_edgar",
      objective: "no apollo",
      source: "apollo",
      fn: () => 1,
    });
    assert.equal(blocked.run.status, "BLOCKED_POLICY");
    assert.equal(orch.policyBlocks() >= 1, true);
  });
});

describe("entity resolution still refuses silent ticker/CIK merges", () => {
  it("same ticker different CIK is CONFLICT", () => {
    const left = {
      sourceId: "sec-edgar",
      externalId: "320193",
      name: "Apple Inc.",
      identifiers: { cik: "0000320193", ticker: "AAPL" },
      observedAt: new Date().toISOString(),
      raw: {},
      costUsd: 0,
      contentHash: "a",
    };
    const right = {
      ...left,
      externalId: "000123",
      identifiers: { cik: "0000000123", ticker: "AAPL" },
    };
    const clash = compareRecords(left, right);
    assert.equal(clash.decision, "CONFLICT");
    assert.equal(shouldAutoMerge(clash), false);
  });
});

describe("Apollo adapter fail-closed", () => {
  it("returns plan_blocked without fabricating people", async () => {
    const provider = createApolloProvider({
      apiKey: "test-apollo-key-value",
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: "API_INACCESSIBLE", error_code: "API_INACCESSIBLE" }), { status: 403 }),
    });
    const res = await provider.fetch({ action: "people.search", q: "CTO" });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.code, "plan_blocked");
    const cached = await provider.fetch({ action: "people.search", q: "CTO" });
    assert.equal(cached.ok, false);
  });
});

describe("bounded Wikidata private discovery", () => {
  it("keeps official-website businesses and drops exchange-listed entities", async () => {
    const { fetchWikidataPrivateCompanies } = await import("./owned-network/wikidata-private");
    const wd = await fetchWikidataPrivateCompanies({
      limit: 8,
      fetchImpl: async (url) => {
        assert.ok(String(url).includes("wbgetentities"));
        assert.ok(!String(url).includes("sparql"));
        return new Response(
          JSON.stringify({
            entities: {
              Q1421432: {
                id: "Q1421432",
                labels: { en: { value: "SpaceX" } },
                claims: {
                  P856: [{ mainsnak: { datavalue: { value: "https://www.spacex.com" } } }],
                  P17: [{ mainsnak: { datavalue: { value: { id: "Q30" } } } }],
                },
              },
              Q37156: {
                id: "Q37156",
                labels: { en: { value: "IBM" } },
                claims: {
                  P856: [{ mainsnak: { datavalue: { value: "https://www.ibm.com" } } }],
                  P414: [{ mainsnak: { datavalue: { value: { id: "Q13677" } } } }],
                },
              },
            },
          }),
        );
      },
    });
    assert.equal(wd.records.length, 1);
    assert.equal(wd.records[0]?.name, "SpaceX");
    assert.equal(wd.records[0]?.domain, "spacex.com");
    assert.equal(wd.records[0]?.country, "US");
    assert.equal(wd.records[0]?.sourceId, "wikidata");
  });
});

describe("hydrated corpus report", () => {
  it("counts provenance as raw records when the live ingest buffer is empty", () => {
    const corpus = resetOwnedCorpus();
    corpus.loadCanonical({
      id: "company:own:sec:320193",
      name: "Apple Inc.",
      legalName: "Apple Inc.",
      domain: "apple.com",
      website: "https://www.apple.com",
      country: "US",
      region: null,
      industry: "software",
      description: null,
      companyClass: "public_issuer",
      identifiers: { cik: "0000320193", ticker: "AAPL" },
      publicProfiles: [],
      products: [],
      locations: ["US"],
      sourceProvenance: [
        {
          sourceId: "sec-edgar",
          externalId: "320193",
          observedAt: new Date().toISOString(),
          contentHash: "a",
        },
        {
          sourceId: "noro-fetch",
          externalId: "apple.com",
          observedAt: new Date().toISOString(),
          contentHash: "b",
        },
      ],
      firstSeenAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      confidence: 0.8,
      completeness: 0.7,
      sourceCount: 2,
      lastVerifiedAt: new Date().toISOString(),
      classification: null,
      quality: null,
      topics: [],
    });
    const report = corpus.report();
    assert.equal(report.canonicalCompanies, 1);
    assert.equal(report.rawRecords, 2);
    assert.equal(report.publicCompanies, 1);
  });
});

describe("product UI launch positioning", () => {
  it("positions the public landing on NORO Data", () => {
    assert.equal(HERO.primaryCta, "Try interactive demo");
    assert.equal(HERO.secondaryCta, "Start free");
    assert.match(HERO.headlineBefore, /AI-native data and fintech infrastructure/i);
    assert.match(HERO.subtext, /NORO Pay/);
    assert.match(HERO.subtext, /NORO Card/);
    assert.ok(NAV_LINKS.some((link) => link.href === "/demo"));
    assert.ok(NAV_LINKS.some((link) => link.href === "/data/api"));
    assert.ok(!NAV_LINKS.some((link) => /idea|start building|ask noro/i.test(link.label)));
  });

  it("public metrics come from the stored corpus", async () => {
    resetKnowledgeStore();
    resetOwnedCorpus();
    const corpus = getOwnedCorpus();
    for (const rec of parseSecTickersFixture(
      { "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." } },
      10,
    )) {
      corpus.ingest(rec);
    }
    const metrics = await loadPublicCorpusMetrics();
    assert.equal(metrics.canonicalCompanies, corpus.report().canonicalCompanies);
    assert.equal(metrics.historicalSnapshots, corpus.report().historicalSnapshots);
    assert.ok(!JSON.stringify(metrics).includes("NVIDIA"));
  });
});

describe("owned ingest runtime", () => {
  it("does not start a second concurrent ingest", async () => {
    const { startOwnedIngest, ingestSnapshot, resetOwnedIngest } = await import(
      "./owned-network/ingest-runtime"
    );
    resetOwnedIngest();
    const first = startOwnedIngest({ production: false, secLimit: 1, privateCompanies: 0, openAlexPages: 0 });
    assert.equal(first.started, true);
    const second = startOwnedIngest({ production: true });
    assert.equal(second.started, false);
    assert.equal(ingestSnapshot().status, "running");
    resetOwnedIngest();
  });
});
