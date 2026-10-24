import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  bootstrapEcbHistory,
  createKnowledgeStore,
  historicalTrackingAllowed,
  ingestFxRates,
  ingestFromEngine,
  ingestWorldBank,
  parseEcbXml,
  proposeAiJoin,
  RANKING_VERSION,
  resetKnowledgeStore,
} from "./intelligence";
import { createMemoryStore } from "./store";
import { handleIntelligence } from "./intelligence-http";
import { MCP_TOOL_CONTRACT } from "./intelligence";

const ECB_FIXTURE = `
<gesmes:Envelope>
  <Cube>
    <Cube time="2026-09-14">
      <Cube currency="USD" rate="1.10"/>
      <Cube currency="GBP" rate="0.84"/>
    </Cube>
    <Cube time="2026-09-15">
      <Cube currency="USD" rate="1.12"/>
      <Cube currency="GBP" rate="0.85"/>
    </Cube>
    <Cube time="2026-09-16">
      <Cube currency="USD" rate="1.1537"/>
      <Cube currency="GBP" rate="0.86"/>
    </Cube>
  </Cube>
</gesmes:Envelope>
`;

describe("ECB XML parser", () => {
  it("extracts dated rate cubes without fabricating values", () => {
    const days = parseEcbXml(ECB_FIXTURE);
    assert.equal(days.length, 3);
    assert.equal(days[0]?.date, "2026-09-14");
    assert.equal(days[2]?.rates.USD, 1.1537);
  });
});

describe("historical ingest", () => {
  it("appends snapshots and never overwrites T0", () => {
    const store = createKnowledgeStore();
    ingestFxRates(store, {
      base: "EUR",
      date: "2026-09-14",
      rates: { USD: 1.1 },
      providerId: "frankfurter-ecb",
    });
    ingestFxRates(store, {
      base: "EUR",
      date: "2026-09-15",
      rates: { USD: 1.12 },
      providerId: "frankfurter-ecb",
    });
    ingestFxRates(store, {
      base: "EUR",
      date: "2026-09-14",
      rates: { USD: 9.99 },
      providerId: "frankfurter-ecb",
    });
    const hist = store.history("fxpair:EUR/USD", "rate");
    assert.equal(hist.length, 2);
    assert.equal(hist[0]?.value, 1.1);
    assert.equal(hist[1]?.value, 1.12);
    const t0 = hist.find((s) => s.observedAt.startsWith("2026-09-14"));
    assert.equal(t0?.value, 1.1);
  });

  it("joins currency, pair, topic, and ECB company deterministically", () => {
    const store = createKnowledgeStore();
    ingestFxRates(store, {
      base: "EUR",
      date: "2026-09-16",
      rates: { USD: 1.15 },
      providerId: "ecb-xml",
    });
    const pair = store.getEntity("fxpair:EUR/USD");
    const rels = store.neighbors(pair!.id);
    assert.ok(rels.some((r) => r.kind === "BASE" && r.toId === "currency:EUR" && r.canonical));
    assert.ok(rels.some((r) => r.kind === "QUOTE" && r.toId === "currency:USD" && r.canonical));
    assert.ok(store.getEntity("company:ecb"));
    assert.ok(store.getEntity("website:ecb.europa.eu"));
  });

  it("does not make low-confidence AI joins canonical", () => {
    const store = createKnowledgeStore();
    ingestFxRates(store, { base: "EUR", date: "2026-09-16", rates: { USD: 1.1 }, providerId: "ecb-xml" });
    const rel = store.relate(
      proposeAiJoin({
        fromId: "currency:EUR",
        toId: "currency:USD",
        kind: "SAME_AS",
        confidence: 0.4,
        reason: "ambiguous semantic guess",
        evidence: { note: "must not become canonical" },
        modelVersion: "test-model",
      }),
    );
    assert.equal(rel.canonical, false);
    assert.equal(rel.method, "ai");
  });

  it("computes velocity from stored observations only", () => {
    const store = createKnowledgeStore();
    ingestFxRates(store, { base: "EUR", date: "2026-09-14", rates: { USD: 1.1 }, providerId: "ecb-xml" });
    ingestFxRates(store, { base: "EUR", date: "2026-09-15", rates: { USD: 1.12 }, providerId: "ecb-xml" });
    ingestFxRates(store, { base: "EUR", date: "2026-09-16", rates: { USD: 1.1537 }, providerId: "ecb-xml" });
    const signal = store.computeSignal("fxpair:EUR/USD", "rate");
    assert.ok(signal);
    assert.equal(signal.method, "deterministic_timeseries");
    assert.ok((signal.signals.velocity ?? 0) > 0);
    assert.ok((signal.signals.growthRate ?? 0) > 0);
    const ranked = store.rebuildRankings("fx_pair", "available");
    assert.equal(ranked[0]?.rankingVersion, RANKING_VERSION);
    assert.match(String(ranked[0]?.explanation.why), /ranked #1 because/);
  });

  it("records INCREASED change events separately from snapshots", () => {
    const store = createKnowledgeStore();
    ingestFxRates(store, { base: "EUR", date: "2026-09-14", rates: { USD: 1.1 }, providerId: "ecb-xml" });
    ingestFxRates(store, { base: "EUR", date: "2026-09-16", rates: { USD: 1.2 }, providerId: "ecb-xml" });
    assert.ok(store.changes.some((c) => c.kind === "INCREASED" && c.entityId === "fxpair:EUR/USD"));
    assert.ok(store.snapshots.length >= 2);
  });

  it("ingests World Bank year observations as history", () => {
    const store = createKnowledgeStore();
    ingestWorldBank(store, {
      indicator: "SP.POP.TOTL",
      country: "WLD",
      observations: [
        { year: "2022", value: 7.9e9, indicatorName: "Population" },
        { year: "2023", value: 8.0e9, indicatorName: "Population" },
      ],
      providerId: "world-bank",
    });
    const hist = store.history("metric:worldbank:SP.POP.TOTL:WLD", "value");
    assert.equal(hist.length, 2);
    assert.equal(hist[0]?.value, 7.9e9);
  });

  it("refuses YouTube as a historical corpus", () => {
    assert.equal(historicalTrackingAllowed("youtube"), false);
    assert.equal(historicalTrackingAllowed("noro-fetch"), false);
    assert.equal(historicalTrackingAllowed("frankfurter-ecb"), true);
  });
});

describe("bootstrap fixture fetch", () => {
  it("loads ECB history through a mocked 90d document", async () => {
    const store = createKnowledgeStore();
    const result = await bootstrapEcbHistory(store, {
      maxDays: 3,
      fetchImpl: async () => new Response(ECB_FIXTURE, { status: 200 }),
    });
    assert.equal(result.days, 3);
    assert.ok(result.snapshots > 0);
    assert.ok(store.agentRuns.some((a) => a.agent === "AcquisitionPlanner" && a.status === "ok"));
  });
});

describe("intelligence HTTP", () => {
  beforeEach(() => {
    resetKnowledgeStore();
  });

  async function customer() {
    const store = createMemoryStore();
    const account = await store.createAccount("intel@example.com");
    await entitleTestAccount(store, account.id, "intelligence");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const knowledge = resetKnowledgeStore();
    ingestFxRates(knowledge, {
      base: "EUR",
      date: "2026-09-14",
      rates: { USD: 1.1, GBP: 0.84 },
      providerId: "ecb-xml",
    });
    ingestFxRates(knowledge, {
      base: "EUR",
      date: "2026-09-16",
      rates: { USD: 1.15, GBP: 0.86 },
      providerId: "ecb-xml",
    });
    return { store, secret: key.plaintextOnce!, account };
  }

  it("rejects invalid keys", async () => {
    const store = createMemoryStore();
    const res = await handleIntelligence({
      store,
      authorization: "Bearer noro_nope",
      method: "GET",
      resource: "trends",
      input: {},
    });
    assert.equal(res.status, 401);
    assert.equal((res.body as { fabricated?: boolean }).fabricated, false);
  });

  it("returns explainable trends from stored observations", async () => {
    const { store, secret } = await customer();
    const res = await handleIntelligence({
      store,
      authorization: `Bearer ${secret}`,
      method: "GET",
      resource: "trends",
      input: { topic: "fx_pair" },
    });
    assert.equal(res.status, 200);
    const rows = (res.body as { data: Array<{ rank: number; evidence: { why: string } }> }).data;
    assert.ok(rows.length >= 1);
    assert.match(rows[0]!.evidence.why, /ranked/);
    assert.equal((res.body as { origin: string }).origin, "DERIVED");
  });

  it("returns 402 before work when the balance is empty", async () => {
    const { store, secret, account } = await customer();
    account.creditBalance = 0;
    const res = await handleIntelligence({
      store,
      authorization: `Bearer ${secret}`,
      method: "GET",
      resource: "entities",
      input: {},
    });
    assert.equal(res.status, 402);
  });

  it("isolates watchlists across customers", async () => {
    const a = await customer();
    const bAccount = await a.store.createAccount("other@example.com");
    await entitleTestAccount(a.store, bAccount.id, "intelligence");
    const bKey = await a.store.issueKey(bAccount.id, "b", ["*"]);
    await handleIntelligence({
      store: a.store,
      authorization: `Bearer ${a.secret}`,
      method: "POST",
      resource: "watchlists",
      input: { name: "a", targets: [{ key: "fxpair:EUR/USD", type: "fx_pair" }] },
    });
    const listed = await handleIntelligence({
      store: a.store,
      authorization: `Bearer ${bKey.plaintextOnce}`,
      method: "GET",
      resource: "watchlists",
      input: {},
    });
    const data = (listed.body as { data: unknown[] }).data;
    assert.equal(data.length, 0);
  });

  it("exposes MCP tool contracts without requiring an MCP server", () => {
    assert.ok(MCP_TOOL_CONTRACT.some((t) => t.name === "search_intelligence"));
    assert.ok(MCP_TOOL_CONTRACT.some((t) => t.name === "create_watchlist"));
  });

  it("rejects revoked keys", async () => {
    const { store, secret, account } = await customer();
    const key = await store.findKey(secret);
    assert.ok(key);
    await store.revokeKey(account.id, key.id);
    const res = await handleIntelligence({
      store,
      authorization: `Bearer ${secret}`,
      method: "GET",
      resource: "trends",
      input: {},
    });
    assert.equal(res.status, 401);
  });

  it("does not rank pairs with a single observation", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("thin@example.com");
    await entitleTestAccount(store, account.id, "intelligence");
    const key = await store.issueKey(account.id, "k", ["*"]);
    const knowledge = resetKnowledgeStore();
    ingestFxRates(knowledge, {
      base: "EUR",
      date: "2026-09-16",
      rates: { USD: 1.15 },
      providerId: "ecb-xml",
    });
    const res = await handleIntelligence({
      store,
      authorization: `Bearer ${key.plaintextOnce}`,
      method: "GET",
      resource: "rankings",
      input: { topic: "fx_pair" },
    });
    assert.equal(res.status, 200);
    const rows = (res.body as { data: unknown[] }).data;
    assert.equal(rows.length, 0);
  });

  it("returns company intelligence for the ECB domain join", async () => {
    const { store, secret } = await customer();
    const res = await handleIntelligence({
      store,
      authorization: `Bearer ${secret}`,
      method: "GET",
      resource: "companies",
      id: "ecb.europa.eu",
      input: {},
    });
    assert.equal(res.status, 200);
    assert.equal((res.body as { origin: string }).origin, "STORE_HIT");
  });
});

describe("ingestFromEngine policy", () => {
  it("does not snapshot YouTube payloads", async () => {
    const store = resetKnowledgeStore();
    await ingestFromEngine(
      {
        id: "youtube.video",
        category: "youtube",
        action: "video",
        title: "v",
        summary: "",
        state: "internal-beta",
        sourceClass: "C",
        legal: "CLEARED WITH CONDITIONS",
        legalNote: "",
        credits: 1,
        freshnessSlaSeconds: 3600,
        cacheTtlSeconds: 3600,
        rateLimitPerMinute: 30,
        primaryProviderId: "youtube",
        fallbackProviderId: null,
        commerciallyRedistributable: false,
        accessible: true,
        sellingPricePerCallUsd: { amountUsd: 0.002, kind: "ASSUMPTION", note: "" },
        internalCogsUsd: { amountUsd: 0, kind: "FACT", note: "" },
      },
      { id: "dQw4w9WgXcQ" },
      {
        ok: true,
        raw: {},
        normalized: {
          fields: {
            viewCount: { provenance: "raw", value: 1000 },
          },
        },
        costUsd: 0,
        costKind: "FACT",
      },
      "youtube",
    );
    assert.equal(store.snapshots.length, 0);
  });
});
