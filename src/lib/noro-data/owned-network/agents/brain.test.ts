import assert from "node:assert/strict";
import { beforeEach, afterEach, it, mock } from "node:test";
import { askNoro, getAskSession } from "./ask";
import { getOrchestrator, resetOrchestrator } from "./orchestrator";
import { getOwnedCorpus, resetOwnedCorpus } from "../corpus";
import { getKnowledgeStore, resetKnowledgeStore } from "../../intelligence";
import { persistPerson, resetPeopleStore } from "../people";
import { contentHash } from "../../canonical";
import { clearVerifyCache, setCachedVerify, verifyCacheKey } from "../../verify/cache";
import profileFixture from "../../verify/example-profile.json";
import type { VerifiedProfile } from "../../verify/types";
import { getStore, resetStore } from "../../store";
import { researchMemory } from "./research-memory";
import { launchAsk } from "../../launch-ask";
import { handleIntelligence } from "../../intelligence-http";
import { resetRuntime, getRuntime } from "../../runtime";
import { applyBillingObservation, bindCheckout, createBillingContract, resetBillingMemory } from "../../billing-repository";
import { LAUNCH_OFFERS } from "../../launch-offers";
import { LIVE_LAUNCH_CATALOG } from "../../launch-catalog";
import { consumeLaunchQuota, launchUsage } from "../../launch-quota";

beforeEach(() => { resetOwnedCorpus(); resetKnowledgeStore(); resetPeopleStore(); resetOrchestrator(); clearVerifyCache(); resetStore(); resetRuntime(); resetBillingMemory(); });
afterEach(() => mock.restoreAll());
function company(name = "Acme", country = "DE") {
  return getOwnedCorpus().ingest({ sourceId: "wikidata", externalId: `Q_${name}`, name, domain: `${name.toLowerCase()}.example`, website: null, country, industry: "Software", identifiers: { wikidata: `Q_${name}` }, observedAt: new Date().toISOString(), raw: {}, costUsd: 0, contentHash: contentHash({ name, country }) });
}
const ask = (text = "Find SaaS companies in Germany", extra = {}) => askNoro({ sessionId: `test_${Math.random()}`, text, product: "intelligence", ...extra });
async function account(product: "intelligence" | "leads" = "intelligence") {
  const store = getStore();
  const row = await store.createAccount(`${Math.random()}@example.com`);
  const key = await store.issueKey(row.id, "fixture", ["*"]);
  const contract = await createBillingContract({ accountId: row.id, mode: "test", product, plan: "launch", amountCents: LAUNCH_OFFERS[product].monthlyUsd * 100, credits: 0, ...LIVE_LAUNCH_CATALOG[product] });
  const sessionId = `cs_${contract.id}`;
  await bindCheckout(contract.id, sessionId, contract.priceId!, contract.productId!);
  const start = Math.floor(Date.now() / 1000) - 30;
  await applyBillingObservation({ eventId: `evt_${contract.id}`, eventType: "invoice.paid", created: start, mode: "test", accountId: row.id, contractId: contract.id, sessionId, customerId: "cus_fixture", subscriptionId: `sub_${contract.id}`, status: "active", paymentId: `in_${contract.id}`, periodStart: start, periodEnd: start + 2592000, amountCents: contract.amountCents });
  return { store, row, key };
}
it("simple factual research preserves legacy Ask fields and stored identities", async () => {
  const c = company(); const a = await ask();
  assert.equal(a.results[0].id, c.id); assert.equal(a.storeFirst, true); assert.equal(a.inventedRows, false);
  assert.equal(a.brain.intent.kind, "company_research"); assert.equal(a.brain.STATUS, "COMPLETED");
  assert.equal(a.coverage.matched, 1); assert.deepEqual(a.session.hits, a.results);
});
it("classifies an AI hiring question before tools and explicitly blocks missing hiring evidence", async () => {
  company(); const a = await ask("What companies are hiring AI engineers in Europe?");
  assert.equal(a.brain.intent.kind, "company_intelligence"); assert.equal(a.brain.intent.criteria.hiring, true);
  assert.ok(a.brain.intent.criteria.region?.includes("DE")); assert.equal(a.results.length, 0);
  assert.ok(a.brain.errors.some(e => e.code === "hiring_evidence_unavailable"));
  assert.equal(a.brain.executions[0].stage, "INTENT");
});
it("uses a deterministic multi-step plan and the existing Leads engine", async () => {
  const c = company(); persistPerson({ companyId: c.id, name: "Ada", title: "CTO", sourceId: "wikidata", externalId: "Ada" });
  const a = await ask("Find SaaS companies in Germany then find CTOs and enrich contacts");
  assert.equal(a.brain.intent.kind, "lead_research"); assert.equal(a.brain.icp?.filters.country, "DE");
  assert.equal(a.brain.findings[0].people?.[0].name, "Ada");
  assert.equal(a.brain.findings[0].people?.[0].email, null); assert.equal(a.brain.findings[0].people?.[0].phone, null);
  assert.deepEqual(a.brain.executions.map(e => e.stage), ["INTENT", "PLAN", "RETRIEVAL", "VERIFICATION", "PEOPLE", "SYNTHESIS"]);
  assert.equal(a.brain.findings[0].enrichment?.STATUS, "BLOCKED");
});
it("preserves supporting evidence and provenance verbatim", async () => {
  company(); const c = getOwnedCorpus().listCompanies()[0]; const a = await ask();
  assert.deepEqual(a.brain.findings[0].evidence, c.sourceProvenance);
  assert.deepEqual(a.brain.findings[0].provenance, a.results[0].evidence);
  assert.deepEqual(a.brain.findings[0].sourceDates, c.sourceProvenance.map(e => e.observedAt));
});
it("preserves confidence and freshness rather than manufacturing certainty", async () => {
  company(); const c = getOwnedCorpus().listCompanies()[0]; const a = await ask();
  assert.equal(a.brain.findings[0].confidence, c.confidence); assert.equal(a.brain.findings[0].freshness, c.lastVerifiedAt);
  assert.equal(a.brain.findings[0].verification.STATUS, "UNVERIFIED");
});
it("unavailable acquisition is explicit and never calls any provider or LLM", async () => {
  company(); mock.method(globalThis, "fetch", async () => { throw new Error("unexpected_network"); });
  const gateway = mock.method(getRuntime().gateway, "handle", async () => { throw new Error("unexpected_gateway"); });
  const a = await ask("Find SaaS prospects in Germany and enrich contacts");
  assert.equal(a.brain.availability.paidAcquisition.STATUS, "BLOCKED"); assert.equal(a.brain.availability.paidAcquisition.PROVIDER_REQUIRED, "YES");
  assert.equal(a.brain.providerCalls, 0); assert.equal(gateway.mock.callCount(), 0);
});
it("unsupported request executes no retrieval and records no outcome", async () => {
  company(); const a = await ask("Send emails to all companies");
  assert.equal(a.brain.intent.kind, "unsupported"); assert.equal(a.results.length, 0);
  assert.equal(a.brain.outcome, null); assert.deepEqual(a.brain.actions, []);
  assert.deepEqual(a.brain.executions.map(e => e.stage), ["INTENT"]);
});
it("paused runtime cannot bypass agent controls", async () => {
  company(); getOrchestrator().pause(); const a = await ask();
  assert.equal(a.brain.STATUS, "BLOCKED"); assert.equal(a.coverage.searched, 0); assert.equal(a.results.length, 0); assert.equal(a.brain.outcome, null);
});
it("disabled verification cannot produce unverified synthesis or a successful outcome", async () => {
  company(); getOrchestrator().disableAgent("result_verifier"); const a = await ask();
  assert.equal(a.brain.STATUS, "BLOCKED"); assert.equal(a.results.length, 0); assert.equal(a.brain.outcome, null);
});
it("reuses exact-LEI cached Verify and scopes verification to the registry profile", async () => {
  company(); const c = getOwnedCorpus().listCompanies()[0];
  const profile = structuredClone(profileFixture) as unknown as VerifiedProfile; c.identifiers.lei = profile.fields.lei.value!;
  setCachedVerify(verifyCacheKey({ lei: c.identifiers.lei }), { ok: true, kind: "profile", profile });
  const a = await ask(); assert.equal(a.brain.findings[0].verification.STATUS, "VERIFIED");
  assert.equal(a.brain.findings[0].verification.scope, "cached_registry_profile");
  clearVerifyCache(); assert.equal((await ask()).brain.findings[0].verification.STATUS, "UNVERIFIED");
});
it("rejects mismatched Verify evidence", async () => {
  company(); const c = getOwnedCorpus().listCompanies()[0]; c.identifiers.lei = "OTHER_LEI";
  setCachedVerify(verifyCacheKey({ lei: "OTHER_LEI" }), { ok: true, kind: "profile", profile: structuredClone(profileFixture) as unknown as VerifiedProfile });
  assert.equal((await ask()).brain.findings[0].verification.STATUS, "UNVERIFIED");
});
it("does not fabricate missing evidence or hiring/growth claims", async () => {
  company(); getOwnedCorpus().listCompanies()[0].sourceProvenance = [];
  const a = await ask(); assert.deepEqual(a.brain.findings[0].evidence, []); assert.ok(a.brain.findings[0].missingEvidence.length);
  assert.equal(a.brain.STATUS, "PARTIAL"); assert.equal((await ask("Which companies are growing?")).results.length, 0);
});
it("freshness alone is not a change signal", async () => {
  company(); const a = await ask("What changed recently?"); assert.equal(a.results.length, 0);
});
it("uses observed snapshots and change evidence, never unbacked signals", async () => {
  const c = company(); const graph = getKnowledgeStore(); const at = new Date().toISOString();
  graph.snapshots.push(...[1, 2].map(n => ({ id: `s${n}`, entityId: c.id, metric: "observed_metric", value: n, observedAt: new Date(Date.now() - (3 - n) * 1000).toISOString(), source: "wikidata", provenance: `e${n}`, confidence: .7, createdAt: at })));
  graph.changes.push({ id: "change", entityId: c.id, kind: "INCREASED", metric: "observed_metric", fromValue: 1, toValue: 2, fromSnapshotId: "s1", toSnapshotId: "s2", observedAt: at, evidence: { input: ["s1", "s2"] }, createdAt: at });
  const a = await ask("What changed?"); assert.equal(a.results.length, 1);
  assert.equal(a.brain.findings[0].intelligence?.changes[0].id, "change");
  assert.equal(a.brain.findings[0].intelligence?.history[0].provenance, "e1");
});
it("isolates shared session IDs by account and returns defensive history copies", async () => {
  company(); await ask("Find companies in Germany", { sessionId: "same", accountId: "A" });
  const b = await ask("Find companies in France", { sessionId: "same", accountId: "B", refine: true });
  assert.equal(b.session.turns.length, 2); assert.equal(b.interpreted.filters.country, "FR");
  const a = getAskSession("same", "A")!; a.turns[0].text = "modified";
  assert.notEqual(getAskSession("same", "A")!.turns[0].text, "modified");
});
it("never exposes another account's contacts or watchlists", async () => {
  const c = company(); const graph = getKnowledgeStore();
  graph.upsertEntity({ id: "private", type: "person", canonicalKey: "private", displayName: "Secret", source: "wikidata", storagePolicy: "reusable_attributed", attributes: { accountId: "other", companyId: c.id, provenance: { sourceId: "wikidata" } } });
  graph.createWatchlist("other", "Secret watchlist");
  const a = await ask("Find SaaS companies in Germany and people");
  assert.equal(a.brain.findings[0].people?.length, 0); assert.ok(!JSON.stringify(a).includes("Secret"));
});
it("recommendations never execute list or watchlist writes", async () => {
  company(); const store = getStore();
  const list = mock.method(store, "createSavedList", async () => { throw new Error("unexpected_list"); });
  const watch = mock.method(getKnowledgeStore(), "createWatchlist", () => { throw new Error("unexpected_watchlist"); });
  const a = await ask("Find SaaS prospects in Germany save a list and create a watchlist");
  assert.ok(a.brain.actions.length); assert.ok(a.brain.actions.every(a => !a.executed && a.requiresUserAction));
  assert.equal(list.mock.callCount(), 0); assert.equal(watch.mock.callCount(), 0); assert.equal(a.brain.memory.STATUS, "NOT_RECORDED");
});
it("existing API is additive and canonical metadata preserves evidence and request ID", async () => {
  const a = await account(); company();
  const result = await handleIntelligence({ store: a.store, authorization: `Bearer ${a.key.plaintextOnce}`, resource: "ask", method: "POST", input: { q: "Find SaaS companies in Germany" }, clientRequestId: "req_brain" });
  assert.equal(result.status, 200); const body = result.body as Record<string, any>;
  assert.ok(body.data.results); assert.ok(body.data.summary); assert.equal(body.data.inventedRows, false);
  assert.equal(body.canonical.metadata.requestId, "req_brain"); assert.equal(body.canonical.metadata.provider, "noro-store");
  assert.equal(body.data.brain.requestId, "req_brain");
  assert.deepEqual(body.canonical.metadata.provenance, body.data.brain.provenance);
  assert.equal(body.canonical.metadata.confidence, null);
});
it("records only real completed research in account-scoped existing persistence", async () => {
  const a = await account(); company();
  const result = await launchAsk(a.store, a.row.id, "Find SaaS companies in Germany", "intelligence");
  assert.ok(result?.brain.memory.STATUS.startsWith("RECORDED:"));
  const history = await researchMemory(a.store, a.row.id); assert.equal(history.length, 1); assert.equal(history[0].matched, 1);
  assert.equal(history[0].kind, "research_completed"); assert.deepEqual(await researchMemory(a.store, "other"), []);
  await launchAsk(a.store, a.row.id, "Buy company data", "intelligence"); assert.equal((await researchMemory(a.store, a.row.id)).length, 1);
});
it("leads allowance constrains nested findings as well as legacy results", async () => {
  const a = await account("leads"); company("A"); company("B");
  const remaining = (await launchUsage(a.store, a.row.id, "leads")).remaining;
  await consumeLaunchQuota(a.store, a.row.id, "leads", remaining - 1);
  const result = await launchAsk(a.store, a.row.id, "Find SaaS prospects in Germany", "leads");
  assert.equal(result?.results.length, 1); assert.equal(result?.brain.findings.length, 1); assert.equal(result?.session.hits.length, 1);
  assert.equal((await launchUsage(a.store, a.row.id, "leads")).remaining, 0);
});
it("existing Ask refinement continues using stored company constraints", async () => {
  company(); const sessionId = `refine_${Math.random()}`;
  await ask("Find SaaS companies in Germany", { sessionId });
  const a = await ask("Only those with a ticker", { sessionId, refine: true });
  assert.equal(a.interpreted.filters.country, "DE"); assert.equal(a.interpreted.filters.tickerRequired, true); assert.equal(a.results.length, 0);
});
it("does not reuse tenantless TTL contacts across accounts", async () => {
  const c = company();
  persistPerson({ companyId: c.id, name: "Paid Contact", title: "CTO", email: "paid@example.com", sourceId: "apollo", externalId: "paid" });
  const a = await ask("Find SaaS companies in Germany and CTOs");
  assert.equal(a.brain.findings[0].people?.length, 0); assert.ok(!JSON.stringify(a).includes("paid@example.com"));
});
it("rejects changes whose values disagree with their input evidence", async () => {
  const c = company(); const graph = getKnowledgeStore(); const at = new Date().toISOString();
  graph.snapshots.push(...[1, 2].map(n => ({ id: `s${n}`, entityId: c.id, metric: "metric", value: n, observedAt: at, source: "wikidata", provenance: `e${n}`, confidence: .7, createdAt: at })));
  graph.changes.push({ id: "fake", entityId: c.id, kind: "INCREASED", metric: "metric", fromValue: 1, toValue: 999, fromSnapshotId: "s1", toSnapshotId: "s2", observedAt: at, evidence: {}, createdAt: at });
  const a = await ask("What changed?"); assert.equal(a.results.length, 0); assert.ok(!a.brain.synthesis.includes("999"));
});
