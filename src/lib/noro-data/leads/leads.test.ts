import assert from "node:assert/strict";
import { beforeEach, afterEach, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { applyBillingObservation, bindCheckout, createBillingContract, resetBillingMemory } from "../billing-repository";
import { getStore, resetStore } from "../store";
import { getRuntime, resetRuntime } from "../runtime";
import { resetKnowledgeStore } from "../intelligence";
import { handleIntelligence } from "../intelligence-http";
import { getOwnedCorpus, resetOwnedCorpus } from "../owned-network/corpus";
import { persistPerson, resetPeopleStore } from "../owned-network/people";
import { createApolloProvider, resetApolloPlanCache } from "../providers/apollo";
import { LAUNCH_OFFERS } from "../launch-offers";
import { LIVE_LAUNCH_CATALOG } from "../launch-catalog";
import { consumeLaunchQuota, launchUsage } from "../launch-quota";
import { clearVerifyCache, setCachedVerify, verifyCacheKey } from "../verify/cache";
import profileFixture from "../verify/example-profile.json";
import type { VerifiedProfile } from "../verify/types";
import type { NoroCoreResponse } from "../response";
import { contentHash } from "../canonical";
import { saveIcp, listIcps, icpSchema } from "./icp";
import { discoverLeads } from "./discover";

beforeEach(() => { resetStore(); resetRuntime(); resetBillingMemory(); resetKnowledgeStore(); resetOwnedCorpus(); resetPeopleStore(); resetApolloPlanCache(); clearVerifyCache(); });
afterEach(() => mock.restoreAll());

async function account(product: "leads" | "api" = "leads", existingId?: string) {
  const store = getStore();
  const row = existingId ? (await store.getAccount(existingId))! : await store.createAccount(`${product}-${Math.random()}@example.com`);
  const key = await store.issueKey(row.id, "fixture", ["*"]);
  const contract = await createBillingContract({ accountId: row.id, mode: "test", product, plan: "launch", amountCents: LAUNCH_OFFERS[product].monthlyUsd * 100, credits: 0, ...LIVE_LAUNCH_CATALOG[product] });
  const sessionId = `cs_${contract.id}`;
  await bindCheckout(contract.id, sessionId, contract.priceId!, contract.productId!);
  const start = Math.floor(Date.now() / 1000) - 30;
  await applyBillingObservation({ eventId: `evt_${contract.id}`, eventType: "invoice.paid", created: start, mode: "test", accountId: row.id, contractId: contract.id, sessionId, customerId: "cus_fixture", subscriptionId: `sub_${contract.id}`, status: "active", paymentId: `in_${contract.id}`, periodStart: start, periodEnd: start + 2592000, amountCents: contract.amountCents });
  return { store, row, key };
}
function company(name = "Example", domain: string | null = "example.com", industry: string | null = "Software", country = "US") {
  const id = getOwnedCorpus().ingest({ sourceId: "wikidata", externalId: `Q_${name}`, name, domain, website: domain ? `https://${domain}` : null, country, industry, identifiers: { wikidata: `Q_${name}` }, observedAt: new Date().toISOString(), raw: {}, costUsd: 0, contentHash: contentHash({ name, domain, country }) }).id;
  return getOwnedCorpus().listCompanies().find(c => c.id === id)!;
}
async function setup(filters: Record<string, unknown> = {}) {
  const a = await account();
  const icp = await saveIcp(a.store, a.row.id, { name: "Software US", filters: { country: "US", industry: "Software", ...filters } });
  const c = company();
  return { ...a, icp, c };
}
async function run(a: Awaited<ReturnType<typeof setup>>, input: Record<string, unknown> = {}) {
  return discoverLeads({ store: a.store, accountId: a.row.id, requestId: "req_leads_fixture", input: { icpId: a.icp.id, ...input } });
}

describe("structured ICP persistence", () => {
  it("normalizes supported criteria and deduplicates concurrent identical saves per account", async () => {
    const a = await account();
    const input = { name: "ICP", filters: { country: "us", region: ["US", "GB", "US"] } };
    const saved = await Promise.all(Array.from({ length: 10 }, () => saveIcp(a.store, a.row.id, input)));
    assert.equal(new Set(saved.map(i => i.id)).size, 1);
    assert.deepEqual(saved[0].filters.region, ["GB", "US"]);
    assert.equal((await listIcps(a.store, a.row.id)).length, 1);
    assert.deepEqual(await listIcps(a.store, "other-account"), []);
  });
  it("rejects unsupported or fabricated filters and unbounded requests", () => {
    for (const filters of [{ hiring: true }, { employeeCountMin: 100 }, { momentum: true }, { country: "USA" }]) assert.equal(icpSchema.safeParse({ name: "ICP", filters }).success, false);
    assert.equal(icpSchema.safeParse({ name: "ICP", limit: 1000 }).success, false);
  });
  it("uses existing Prisma JSON persistence across store instances without schema changes", async () => {
    const previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL ??= "postgresql://fixture:fixture@127.0.0.1:1/fixture";
    const { createPrismaStore } = await import("../persist");
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    const rows = new Map<string, { body: string }>();
    const client = { noroDataIdempotency: { upsert: async (args: { where: { id: string }; create: { body: string }; update: { body: string } }) => { rows.set(args.where.id, { body: args.update.body }); }, findUnique: async (args: { where: { id: string } }) => rows.get(args.where.id) ?? null } } as unknown as PrismaClient;
    const saved = await saveIcp(createPrismaStore(client), "account-a", { name: "Persisted" });
    assert.equal((await listIcps(createPrismaStore(client), "account-a"))[0].id, saved.id);
    assert.deepEqual(await listIcps(createPrismaStore(client), "account-b"), []);
    assert.equal(rows.size, 1);
  });
});

describe("evidence-based company to saved-list workflow", () => {
  it("qualifies and ranks by existing retrieval fields, preserving evidence, score and freshness", async () => {
    const a = await setup();
    company("Unknown Industry", "unknown.example", null);
    company("Other Country", "other.example", "Software", "GB");
    const weaker = company("No Domain", null);
    const result = await run(a);
    assert.equal(result.status, 200);
    const data = result.body.data!;
    assert.equal(data.companies.length, 2);
    assert.equal(data.companies[0].id, a.c.id);
    assert.equal(data.companies[1].id, weaker.id);
    assert.equal(data.companies[0].score, a.c.confidence);
    assert.deepEqual(data.companies[0].provenance, a.c.sourceProvenance);
    assert.equal(data.companies[0].freshness, a.c.lastVerifiedAt);
    assert.ok(data.companies[0].reasons.some(r => r.includes("industry")));
    assert.ok(data.qualification.some(q => !q.ok && q.missing.includes("industry")));
  });
  it("does not qualify a public issuer as Financial Services without industry evidence", async () => {
    const a = await setup({ industry: "Financial Services" });
    a.c.companyClass = "public_issuer";
    const result = await run(a);
    assert.equal(result.body.data!.companies.length, 0);
    assert.equal(result.body.data!.qualification[0].ok, false);
  });
  it("uses explicit company identity and requested role for stored normalized people", async () => {
    const a = await setup({ peopleRole: "CTO" });
    const p = persistPerson({ companyId: a.c.id, name: "Ada", title: "CTO", sourceId: "wikidata", externalId: "Q_person" })!;
    persistPerson({ companyId: a.c.id, name: "Wrong Role", title: "CEO", sourceId: "wikidata", externalId: "Q_wrong" });
    persistPerson({ companyId: "other-company", name: "Wrong Company", title: "CTO", sourceId: "wikidata", externalId: "Q_other" });
    const result = await run(a, { companyId: a.c.id, includePeople: true, save: true });
    assert.equal(result.body.data!.people.length, 1);
    assert.equal(result.body.data!.people[0].id, p.id);
    assert.equal(result.body.data!.people[0].email, null);
    assert.equal(result.body.data!.people[0].contactVerification.deliverability, "NOT_VERIFIED");
    const list = (await a.store.listSavedLists(a.row.id))[0];
    assert.equal(list.items.length, 2);
    assert.equal(list.items.find(i => i.kind === "person")!.payload.companyId, a.c.id);
    assert.equal(list.items.find(i => i.kind === "company")!.payload.score, a.c.confidence);
    await run(a, { companyId: a.c.id, includePeople: true, save: true, listId: list.id });
    assert.equal((await a.store.listSavedLists(a.row.id)).length, 1);
    assert.equal(list.items.length, 2);
  });
  it("does not accept another account's ICP/list or a company that fails qualification", async () => {
    const a = await setup();
    const foreign = await a.store.createSavedList("other", "Other", "leads");
    assert.equal((await run(a, { save: true, listId: foreign.id })).status, 404);
    assert.equal((await run(a, { companyId: "unqualified" })).status, 400);
    const result = await discoverLeads({ store: a.store, accountId: "other", requestId: "req_other", input: { icpId: a.icp.id } });
    assert.equal(result.status, 404);
  });
  it("reports unavailable providers as blocked without fabricated people", async () => {
    const a = await setup();
    mock.method(getRuntime().router, "get", () => undefined);
    const result = await run(a, { companyId: a.c.id, includePeople: true, confirmPaid: true });
    assert.deepEqual(result.body.data!.people, []);
    assert.equal(result.body.data!.availability.people.STATUS, "BLOCKED");
    assert.equal(result.body.data!.availability.people.PROVIDER_REQUIRED, "YES");
  });
  it("reuses Apollo hydration through the gateway and saves only references for TTL contacts", async () => {
    const a = await setup({ peopleRole: "CTO" });
    await account("api", a.row.id);
    let calls = 0;
    const provider = createApolloProvider({ apiKey: "fixture-key-123", fetchImpl: async () => { calls++; return Response.json({ people: [{ id: "a1", name: "Ada", title: "CTO", email: "ada@example.com", organization: { primary_domain: "example.com" } }, { id: "bad", name: "Foreign", title: "CTO", organization: { primary_domain: "foreign.example" } }] }); } });
    mock.method(getRuntime().router, "get", (id: string) => id === "apollo" ? provider : undefined);
    const result = await run(a, { companyId: a.c.id, includePeople: true, confirmPaid: true, save: true });
    assert.equal(calls, 1);
    assert.equal(result.body.data!.people.length, 1);
    assert.equal(result.body.data!.people[0].email, "ada@example.com");
    const saved = (await a.store.listSavedLists(a.row.id))[0].items.find(i => i.kind === "person")!;
    assert.equal(saved.payload.contactFieldsOmitted, true);
    assert.equal("email" in saved.payload, false);
    assert.equal("phone" in saved.payload, false);
    assert.equal((await a.store.listUsage(a.row.id)).find(u => u.provider === "apollo")?.providerUnits, 1);
  });
  it("enriches one company-linked person through existing funded controls and keeps delivery unverified", async () => {
    const a = await setup();
    const person = persistPerson({ companyId: a.c.id, name: "Ada", title: "CTO", sourceId: "wikidata", externalId: "Q_ada" })!;
    let calls = 0;
    const provider = createApolloProvider({ apiKey: "fixture-key-123", fetchImpl: async () => { calls++; return Response.json({ person: { id: "a1", name: "Ada", email: "ada@example.com", organization: { primary_domain: "example.com" } } }); } });
    mock.method(getRuntime().router, "get", (id: string) => id === "apollo" ? provider : undefined);
    const preview = await run(a, { companyId: a.c.id, enrich: true, personId: person.id });
    assert.equal(preview.body.data!.companies[0].enrichment.STATUS, "BLOCKED");
    assert.equal(calls, 0);
    const result = await run(a, { companyId: a.c.id, enrich: true, personId: person.id, confirmPaid: true, save: true });
    assert.equal(calls, 1);
    assert.equal(result.body.data!.companies[0].enrichment.STATUS, "AVAILABLE");
    assert.equal(result.body.data!.people[0].email, "ada@example.com");
    assert.equal(result.body.data!.people[0].contactVerification.deliverability, "NOT_VERIFIED");
    const saved = (await a.store.listSavedLists(a.row.id))[0].items.find(i => i.kind === "person")!;
    assert.equal(saved.payload.source, "apollo");
    assert.equal("email" in saved.payload, false);
  });
  it("cannot call enrichment with insufficient balance", async () => {
    const a = await setup();
    const person = persistPerson({ companyId: a.c.id, name: "Ada", sourceId: "wikidata", externalId: "Q_ada" })!;
    let calls = 0;
    const provider = createApolloProvider({ apiKey: "fixture-key-123", fetchImpl: async () => { calls++; return Response.json({}); } });
    mock.method(getRuntime().router, "get", (id: string) => id === "apollo" ? provider : undefined);
    await a.store.forceCreditBalance(a.row.id, 0);
    const result = await run(a, { companyId: a.c.id, enrich: true, personId: person.id, confirmPaid: true });
    assert.equal(calls, 0);
    assert.equal(result.body.data!.companies[0].enrichment.STATUS, "BLOCKED");
  });
  it("reuses an exact LEI Verify cache result; never labels unknown contacts or missing registry facts verified", async () => {
    const a = await setup();
    assert.equal((await run(a)).body.data!.companies[0].verification.STATUS, "BLOCKED");
    const profile = profileFixture as VerifiedProfile;
    a.c.identifiers.lei = profile.fields.lei.value!;
    setCachedVerify(verifyCacheKey({ lei: a.c.identifiers.lei }), { ok: true, kind: "profile", profile });
    assert.equal((await run(a)).body.data!.companies[0].verification.STATUS, "AVAILABLE");
  });
  it("enforces Leads allowance before provider work", async () => {
    const a = await setup();
    await consumeLaunchQuota(a.store, a.row.id, "leads", LAUNCH_OFFERS.leads.limit);
    const result = await run(a, { companyId: a.c.id, includePeople: true, confirmPaid: true });
    assert.equal(result.status, 402);
  });
  it("excludes expired provider contacts instead of saving stale contact data", async () => {
    const a = await setup();
    const person = persistPerson({ companyId: a.c.id, name: "Stale", sourceId: "apollo", externalId: "old" })!;
    person.observedAt = "2020-01-01T00:00:00Z";
    person.provenance.observedAt = person.observedAt;
    const result = await run(a, { companyId: a.c.id, includePeople: true, save: true });
    assert.deepEqual(result.body.data!.people, []);
    assert.equal((await a.store.listSavedLists(a.row.id))[0].items.length, 1);
  });
  it("respects enrichment kill switches before provider calls", async () => {
    const a = await setup();
    const person = persistPerson({ companyId: a.c.id, name: "Ada", sourceId: "wikidata", externalId: "Q_ada" })!;
    await a.store.setKill("people.enrich", true);
    const result = await run(a, { companyId: a.c.id, enrich: true, personId: person.id, confirmPaid: true });
    assert.equal(result.body.data!.companies[0].enrichment.STATUS, "BLOCKED");
    assert.match(String(result.body.data!.companies[0].enrichment.reason), /kill switch/);
  });
});

describe("Leads HTTP and canonical integration", () => {
  it("serves the new routes and retains canonical validation/size errors", async () => {
    const a = await account(); company();
    const { POST, GET } = await import("../../../app/api/v1/noro-data/leads/icps/route");
    const headers = { authorization: `Bearer ${a.key.plaintextOnce}`, "content-type": "application/json" };
    const response = await POST(new NextRequest("https://example.com/api/v1/noro-data/leads/icps", { method: "POST", headers, body: JSON.stringify({ name: "Route ICP" }) }));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.canonical.data.icp.id, body.data.icp.id);
    assert.equal((await GET(new NextRequest("https://example.com/api/v1/noro-data/leads/icps", { headers }))).status, 200);
    const malformed = await POST(new NextRequest("https://example.com/api/v1/noro-data/leads/icps", { method: "POST", headers, body: "[" }));
    assert.equal(malformed.status, 400);
    const oversized = await POST(new NextRequest("https://example.com/api/v1/noro-data/leads/icps", { method: "POST", headers: { ...headers, "content-length": "40000" }, body: "{}" }));
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).canonical.errors[0].code, "payload_too_large");
  });
  it("saves/retrieves an ICP and discovers via the existing authenticated canonical adapter", async () => {
    const a = await account(); company();
    const base = { store: a.store, authorization: `Bearer ${a.key.plaintextOnce}`, method: "POST", resource: "leads/icps", input: { name: "API ICP", filters: { country: "US" } } };
    const created = await handleIntelligence(base);
    assert.equal(created.status, 200);
    const id = (created.body.data as { icp: { id: string } }).icp.id;
    const listed = await handleIntelligence({ ...base, method: "GET", input: {} });
    assert.equal((listed.body.data as { icps: unknown[] }).icps.length, 1);
    const discovered = await handleIntelligence({ ...base, resource: "leads/discover", input: { icpId: id } });
    assert.equal(discovered.status, 200);
    assert.deepEqual((discovered.body.canonical as NoroCoreResponse).data, discovered.body.data);
    assert.equal((await launchUsage(a.store, a.row.id, "leads")).used, 1);
  });
  it("preserves authentication, key scopes, rate limits and unavailable-method controls", async () => {
    const a = await account();
    const base = { store: a.store, method: "GET", resource: "leads/icps", input: {} };
    assert.equal((await handleIntelligence(base)).status, 401);
    const restricted = await a.store.issueKey(a.row.id, "restricted", ["companies.search"]);
    assert.equal((await handleIntelligence({ ...base, authorization: `Bearer ${restricted.plaintextOnce}` })).status, 403);
    assert.equal((await handleIntelligence({ ...base, authorization: `Bearer ${a.key.plaintextOnce}`, method: "DELETE" })).status, 405);
    await a.store.hitRateLimit(`leads-workflow:${a.row.id}`, 1);
    for (let i = 0; i < 20; i++) await a.store.hitRateLimit(`leads-workflow:${a.row.id}`, 20);
    assert.equal((await handleIntelligence({ ...base, authorization: `Bearer ${a.key.plaintextOnce}` })).status, 429);
  });
});
