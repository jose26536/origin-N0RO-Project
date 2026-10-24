import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createMemoryStore } from "../store";
import { launchAsk } from "../launch-ask";
import { launchUsage } from "../launch-quota";
import { resetOwnedCorpus } from "../owned-network/corpus";
import { entitleTestAccount } from "../test-helpers/launch-entitlement";
import { verifiedFacts, verifyAnalysis } from "../verify/analysis";
import { explanationWithAnalysis } from "../commerce/intelligence/ai-analysis";
import type { Explanation } from "../commerce/intelligence/ai";
import type { VerifiedProfile } from "../verify/types";
import { AI_LIMITS, analyzeEvidence, analystModelFromEnv, groundAnalysis, type AnalystModel, type EvidenceFact } from "./analyst";

const facts: EvidenceFact[] = [
  { id: "verify:legalName", kind: "VERIFIED_REGISTRY", text: "Legal name: Fixture Robotics Ltd (OFFICIAL_SOURCE, GLEIF)", source: "https://fixture.invalid/lei" },
  { id: "change:c1:0", kind: "OBSERVED_CHANGE", text: "Fixture Robotics: products INCREASED from 12 to 18 (observed 2026-10-01)", source: "NORO observed history" },
];

function fakeModel(raw: string | (() => Promise<string>)): AnalystModel & { calls: number } {
  const m = { provider: "fixture", model: "gpt-4o-mini", calls: 0, async complete() { m.calls++; return { raw: typeof raw === "string" ? raw : await raw(), inputTokens: 4000, outputTokens: 600 }; } };
  return m;
}
const good = JSON.stringify({ summary: "Fixture Robotics is registry-verified and its catalogue grew from 12 to 18 products.", claims: [{ text: "The legal entity is confirmed by the official registry.", evidenceIds: ["verify:legalName"] }, { text: "Products increased from 12 to 18.", evidenceIds: ["change:c1:0"] }], questions: [], limitations: [] });

test("AI analysis is disabled unless explicitly enabled with a priced model, and never in tests", () => {
  assert.equal(analystModelFromEnv({ OPENAI_API_KEY: "sk-fixture" } as NodeJS.ProcessEnv), null);
  assert.equal(analystModelFromEnv({ NORO_AI_ANALYSIS_ENABLED: "1" } as NodeJS.ProcessEnv), null);
  assert.equal(analystModelFromEnv({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-fixture", NORO_AI_ANALYSIS_MODEL: "gpt-unpriced" } as NodeJS.ProcessEnv), null);
  assert.equal(analystModelFromEnv({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-fixture", NODE_TEST_CONTEXT: "1" } as NodeJS.ProcessEnv), null);
  assert.equal(analystModelFromEnv(), null);
  assert.equal(analystModelFromEnv({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-fixture", NODE_ENV: "production" } as NodeJS.ProcessEnv)?.model, "gpt-4o-mini");
});

test("grounded output is labelled AI-generated with cost; unknown evidence and invented numbers are dropped", async () => {
  const store = createMemoryStore(), account = await store.createAccount("ai@example.com");
  const grounded = groundAnalysis(JSON.parse(good), facts);
  assert.equal(grounded.claims.length, 2);
  assert.equal(grounded.summaryGrounded, true);
  const invented = groundAnalysis({ summary: "Revenue hit 1 billion.", claims: [{ text: "Uses unknown id", evidenceIds: ["missing"] }, { text: "Invented metric 1", evidenceIds: ["verify:legalName"] }], questions: [], limitations: [] }, facts);
  assert.equal(invented.claims.length, 0);
  assert.equal(invented.summaryGrounded, false);
  const r = await analyzeEvidence({ store, accountId: account.id, question: "What changed?", facts, model: fakeModel(good) });
  assert.equal(r.status, "GENERATED");
  if (r.status === "GENERATED") assert.ok(r.usage.estimatedCostUsd > 0);
});

test("ungrounded summaries, invalid JSON, provider errors and missing evidence fail closed", async () => {
  const store = createMemoryStore(), account = await store.createAccount("fail@example.com");
  assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts: [], model: fakeModel(good) })).status === "UNAVAILABLE" && (await analyzeEvidence({ store, accountId: account.id, question: "x", facts: [], model: fakeModel(good) })).reason, "no_evidence");
  assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model: null })).reason, "ai_not_enabled");
  assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model: fakeModel("not-json") })).reason, "ai_output_rejected");
  const bad = JSON.stringify({ summary: "Revenue hit 1 billion.", claims: [{ text: "ok", evidenceIds: ["verify:legalName"] }], questions: [], limitations: [] });
  assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model: fakeModel(bad) })).reason, "ai_output_rejected");
  const failing = fakeModel(async () => { throw new Error("down"); });
  assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model: failing })).reason, "ai_provider_error");
});

test("per-account and global daily caps stop calls before the provider is reached", async () => {
  const store = createMemoryStore(), account = await store.createAccount("cap@example.com");
  const model = fakeModel(good);
  for (let i = 0; i < AI_LIMITS.accountDailyCalls; i++) assert.equal((await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model })).status, "GENERATED");
  const blocked = await analyzeEvidence({ store, accountId: account.id, question: "x", facts, model });
  assert.equal(blocked.status === "UNAVAILABLE" && blocked.reason, "ai_daily_limit");
  assert.equal(model.calls, AI_LIMITS.accountDailyCalls);
});

test("evidenceOnly launchAsk skips graph retrieval and still meters AI-only charges", async () => {
  const store = createMemoryStore(), account = await store.createAccount("evidence-only@example.com");
  await entitleTestAccount(store, account.id, "intelligence");
  const disabled = await launchAsk(store, account.id, "registry facts only", "intelligence", undefined, {
    model: null, chargeOnlyWithAnalysis: true, evidenceOnly: true, extraFacts: facts,
  });
  assert.equal(disabled?.charged, false);
  assert.equal(disabled?.analysis.status === "UNAVAILABLE" && disabled.analysis.reason, "ai_not_enabled");
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 0);
  assert.ok(disabled?.evidenceFacts.every(f => f.id.startsWith("verify:") || f.id.startsWith("change:")));
  const answer = JSON.stringify({ summary: "Fixture Robotics is registry-verified and its catalogue grew from 12 to 18 products.", claims: [{ text: "The legal entity is confirmed by the official registry.", evidenceIds: ["verify:legalName"] }, { text: "Products increased from 12 to 18.", evidenceIds: ["change:c1:0"] }], questions: [], limitations: [] });
  const paid = await launchAsk(store, account.id, "registry facts only", "intelligence", undefined, {
    model: fakeModel(answer), chargeOnlyWithAnalysis: true, evidenceOnly: true, extraFacts: facts,
  });
  assert.equal(paid?.charged, true);
  assert.equal(paid?.analysis.status, "GENERATED");
  assert.equal(paid?.results.length, 0, "evidence-only path does not run owned-graph retrieval");
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 1);
});

test("launchAsk keeps the deterministic summary, attaches labelled analysis, meters one ask and records AI cost", async () => {
  const corpus = resetOwnedCorpus();
  corpus.loadCanonical({ id: "ai-fixture-1", name: "Fixture Robotics", legalName: null, domain: "fixture-robotics.example", website: null, country: "GB", region: null, industry: "software", description: "software company", companyClass: "private_company", identifiers: {}, publicProfiles: [], products: [], locations: [], sourceProvenance: [{ sourceId: "test-fixture", externalId: "1", observedAt: "2026-09-28T00:00:00Z", contentHash: "fixture" }], firstSeenAt: "2026-09-28T00:00:00Z", lastSeenAt: "2026-09-28T00:00:00Z", lastVerifiedAt: "2026-09-28T00:00:00Z", confidence: 0.8, completeness: 0.8, sourceCount: 1, classification: null, quality: null, topics: [] });
  const store = createMemoryStore(), account = await store.createAccount("ai-ask@example.com");
  await entitleTestAccount(store, account.id, "intelligence");
  const usage = mock.method(store, "recordUsage");
  const answer = JSON.stringify({ summary: "One stored software company matched.", claims: [{ text: "Fixture Robotics is a stored software company in GB.", evidenceIds: ["company:ai-fixture-1"] }] });
  const r = await launchAsk(store, account.id, "software companies in GB", "intelligence", undefined, { model: fakeModel(answer) });
  assert.ok(r);
  assert.equal(r.summaryKind, "DETERMINISTIC_EVIDENCE_SUMMARY");
  assert.equal(r.analysis.status, "GENERATED");
  assert.ok(r.evidenceFacts.some(f => f.id === "company:ai-fixture-1"));
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 1);
  assert.ok(usage.mock.calls.some(c => c.arguments[0].endpoint === "AI_ANALYSIS" && c.arguments[0].cogsUsd > 0));
  const off = await launchAsk(store, account.id, "software companies in GB", "intelligence", undefined, { model: null });
  assert.equal(off?.analysis.status === "UNAVAILABLE" && off.analysis.reason, "ai_not_enabled");
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 2);
  const failing = fakeModel(async () => { throw new Error("provider down"); });
  const refused = await launchAsk(store, account.id, "software companies in GB", "intelligence", undefined, { model: failing, chargeOnlyWithAnalysis: true });
  assert.equal(refused?.charged, false);
  assert.equal(refused?.analysis.status === "UNAVAILABLE" && refused.analysis.reason, "ai_provider_error");
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 2, "AI-only request is not charged when no analysis is produced");
  const paid = await launchAsk(store, account.id, "software companies in GB", "intelligence", undefined, { model: fakeModel(answer), chargeOnlyWithAnalysis: true });
  assert.equal(paid?.charged, true);
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, 3);
});

test("Leads counts each company once per period: re-running a search is free, new companies are charged", async () => {
  const corpus = resetOwnedCorpus();
  for (const [id, domain] of [["lead-1", "lead-one.example"], ["lead-2", "lead-two.example"]] as const) {
    corpus.loadCanonical({ id, name: id, legalName: null, domain, website: null, country: "GB", region: null, industry: "software", description: "software", companyClass: "private_company", identifiers: {}, publicProfiles: [], products: [], locations: [], sourceProvenance: [{ sourceId: "test-fixture", externalId: id, observedAt: "2026-09-28T00:00:00Z", contentHash: "fixture" }], firstSeenAt: "2026-09-28T00:00:00Z", lastSeenAt: "2026-09-28T00:00:00Z", lastVerifiedAt: "2026-09-28T00:00:00Z", confidence: 0.8, completeness: 0.8, sourceCount: 1, classification: null, quality: null, topics: [] });
  }
  const store = createMemoryStore(), account = await store.createAccount("leads-once@example.com");
  await entitleTestAccount(store, account.id, "leads");
  const first = await launchAsk(store, account.id, "software companies in GB", "leads", undefined, { model: null });
  assert.ok(first && first.results.length >= 1);
  const used = (await launchUsage(store, account.id, "leads")).used;
  assert.ok(used >= 1);
  const again = await launchAsk(store, account.id, "software companies in GB", "leads", undefined, { model: null });
  assert.ok(again);
  assert.equal((await launchUsage(store, account.id, "leads")).used, used, "re-ask of the same companies is not charged again");
  const blocked: { code?: "account_paused" | "rate_limited" | "plan_limit" } = {};
  assert.equal(await launchAsk(store, "missing-account", "software companies in GB", "leads", undefined, { model: null, blocked }), null);
  assert.equal(blocked.code, "account_paused");
});

const profile = {
  query: "Fixture Robotics", kind: "profile", retrievedAt: "2026-10-01T00:00:00Z",
  fields: {
    legalName: { value: "Fixture Robotics Ltd", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: "https://fixture.invalid/lei", retrievedAt: "2026-10-01T00:00:00Z", note: null },
    lei: { value: "FIXTURE0000000000001", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: "https://fixture.invalid/lei", retrievedAt: "2026-10-01T00:00:00Z", note: null },
    entityStatus: { value: "ACTIVE", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    registrationStatus: { value: "ISSUED", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    jurisdiction: { value: "GB", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    registeredAddress: { value: null, status: "NOT_FOUND", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    headquartersAddress: { value: null, status: "NOT_FOUND", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    registrationAuthority: { value: "RA000000", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    registrationNumber: { value: "123", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    legalForm: { value: "Ltd", status: "OFFICIAL_SOURCE", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    parentLei: { value: null, status: "NOT_FOUND", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    ultimateParentLei: { value: null, status: "NOT_FOUND", source: "GLEIF", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    secCik: { value: null, status: "NOT_FOUND", source: "SEC", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
    secTicker: { value: null, status: "NOT_FOUND", source: "SEC", sourceUrl: null, retrievedAt: "2026-10-01T00:00:00Z", note: null },
  },
} as unknown as VerifiedProfile;

test("Verify analysis re-reads the profile server-side, separates registry facts and requires Intelligence allowance", async () => {
  const f = verifiedFacts(profile);
  assert.ok(f.every(x => x.kind === "VERIFIED_REGISTRY"));
  assert.ok(f.some(x => x.id === "verify:legalName" && x.text.includes("Fixture Robotics Ltd")));
  assert.ok(!f.some(x => x.id === "verify:parentLei" || x.id === "verify:secCik"));
  const store = createMemoryStore(), account = await store.createAccount("verify-ai@example.com");
  let runs = 0;
  const run = async () => { runs++; return { ok: true as const, kind: "profile" as const, profile }; };
  let extra: EvidenceFact[] | undefined;
  const ask = (async (_s, _a, _t, product, _r, opts) => { assert.equal(product, "intelligence"); extra = opts?.extraFacts; return null; }) as typeof launchAsk;
  assert.deepEqual(await verifyAnalysis(store, account.id, { lei: "FIXTURE0000000000001" }, { run, ask }), { ok: false, status: 402, code: "intelligence_plan_required" });
  assert.equal(runs, 0, "no registry call without an Intelligence allowance");
  const remaining = async () => 1;
  assert.deepEqual(await verifyAnalysis(store, account.id, { lei: "FIXTURE0000000000001" }, { run, ask, remaining }), { ok: false, status: 402, code: "intelligence_plan_required" });
  assert.equal(runs, 1);
  assert.equal(extra?.[0].kind, "VERIFIED_REGISTRY");
  const limited = (async (_s, _a, _t, _p, _r, opts) => { if (opts?.blocked) opts.blocked.code = "rate_limited"; return null; }) as typeof launchAsk;
  assert.deepEqual(await verifyAnalysis(store, account.id, { lei: "FIXTURE0000000000001" }, { run, ask: limited, remaining }), { ok: false, status: 429, code: "rate_limited" });
  assert.equal((await verifyAnalysis(store, account.id, {}, { run, ask, remaining })).ok, false);
  const amb = await verifyAnalysis(store, account.id, { query: "x" }, { run: async () => ({ ok: true, kind: "ambiguous", query: "x", candidates: [], retrievedAt: "" }), ask, remaining });
  assert.equal(!amb.ok && amb.code, "ambiguous");
});

const explanation: Explanation = { summary: "2 products were added.", whatChanged: ["2 products were added between complete comparable observations."], whyItMayMatter: "x", recommendedQuestions: [], possibleActions: [], evidenceReferences: ["ev1"], limitations: [], confidenceExplanation: "All supported.", adapter: "DETERMINISTIC" };

test("Commerce AI analysis keeps the deterministic explanation, charges one Intelligence ask only on success, and requires a plan", async () => {
  const store = createMemoryStore(), account = await store.createAccount("commerce-ai@example.com");
  const answer = JSON.stringify({ summary: "The store added 2 products.", claims: [{ text: "2 products were added.", evidenceIds: ["signal:fact:0"] }] });
  const noPlan = await explanationWithAnalysis(store, account.id, explanation, fakeModel(answer));
  assert.equal(noPlan.analysis.status === "UNAVAILABLE" && noPlan.analysis.reason, "intelligence_plan_required");
  await entitleTestAccount(store, account.id, "intelligence");
  const before = (await launchUsage(store, account.id, "intelligence")).used;
  const ok = await explanationWithAnalysis(store, account.id, explanation, fakeModel(answer));
  assert.equal(ok.analysis.status, "GENERATED");
  assert.equal(ok.summary, explanation.summary);
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, before + 1);
  const fail = await explanationWithAnalysis(store, account.id, explanation, fakeModel(async () => { throw new Error("down"); }));
  assert.equal(fail.analysis.status === "UNAVAILABLE" && fail.analysis.reason, "ai_provider_error");
  assert.equal((await launchUsage(store, account.id, "intelligence")).used, before + 1);
});
