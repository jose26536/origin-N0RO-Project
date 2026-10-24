import assert from "node:assert/strict";
import { test } from "node:test";
import { createMemoryStore } from "./store";
import { consumeLaunchQuota, launchUsage } from "./launch-quota";
import { launchAsk } from "./launch-ask";
import { resetOwnedCorpus } from "./owned-network/corpus";
import { entitleTestAccount } from "./test-helpers/launch-entitlement";

test("launch quotas are account/product scoped and cannot overspend concurrently", async () => {
 const store = createMemoryStore();
 const a = await store.createAccount("quota-a@example.com"), b = await store.createAccount("quota-b@example.com");
 assert.equal(await consumeLaunchQuota(store, a.id, "intelligence"), false);
 for (const [id, product] of [[a.id,"intelligence"],[b.id,"intelligence"],[a.id,"leads"],[a.id,"api"]] as const) await entitleTestAccount(store,id,product);
 const results = await Promise.all(Array.from({length: 20}, () => consumeLaunchQuota(store, a.id, "intelligence")));
 assert.equal(results.filter(Boolean).length, 5);
 assert.deepEqual(await launchUsage(store, a.id, "intelligence"), { used: 5, limit: 5, remaining: 0, period: "trial", unit: "asks" });
 assert.equal(await consumeLaunchQuota(store, b.id, "intelligence"), true);
 assert.equal(await consumeLaunchQuota(store, a.id, "leads", 10), true);
 assert.equal(await consumeLaunchQuota(store, a.id, "leads"), false);
 assert.equal((await launchUsage(store, a.id, "api")).remaining, 100);
});

test("Ask returns stored evidence, limits Leads results, refunds failed delivery, and leaves empty results honest", async (t) => {
 const corpus = resetOwnedCorpus();
 for (let i=0;i<12;i++) corpus.loadCanonical({ id: `launch-fixture-${i}`, name: `Software ${i}`, legalName: null, domain: `fixture${i}.example`, website: null, country: "US", region: null, industry: "software", description: "software company", companyClass: "private_company", identifiers: {}, publicProfiles: [], products: [], locations: [], sourceProvenance: [{sourceId:"test-fixture",externalId:`${i}`,observedAt:"2026-09-28T00:00:00Z",contentHash:"fixture"}], firstSeenAt:"2026-09-28T00:00:00Z",lastSeenAt:"2026-09-28T00:00:00Z",lastVerifiedAt:"2026-09-28T00:00:00Z",confidence:0.8,completeness:0.8,sourceCount:1,classification:null,quality:null,topics:[] });
 const store=createMemoryStore();const account=await store.createAccount("launch-proof@example.com");
 await entitleTestAccount(store,account.id,"leads"); await entitleTestAccount(store,account.id,"intelligence");
 const originalUsage=store.recordUsage;
 const failure=t.mock.method(store,"recordUsage",async()=>{throw Error("fixture_delivery_failure");});
 await assert.rejects(launchAsk(store,account.id,"Find 12 software companies in the United States","leads"));
 assert.equal((await launchUsage(store,account.id,"leads")).used,0);
 failure.mock.restore();assert.equal(store.recordUsage,originalUsage);
 const leads=await launchAsk(store,account.id,"Find 12 software companies in the United States","leads");
 assert.ok(leads); assert.equal(leads.results.length,10);assert.equal(leads.session.hits.length,10);
 assert.equal(leads.results[0].evidence[0].sourceId,"test-fixture");
 assert.equal(leads.results[0].verificationStatus,"SINGLE_SOURCE");
 assert.equal(await launchAsk(store,account.id,"software","leads"),null);
 const ask=await launchAsk(store,account.id,"zzzznonexistent","intelligence");
 assert.ok(ask);assert.equal(ask.results.length,0);assert.equal(ask.inventedRows,false);
 assert.equal((await launchUsage(store,account.id,"intelligence")).used,1);
});

test("store-only company search never calls paid or free upstream providers on a miss", async () => {
 const { runB2b } = await import("./b2b");
 const { CAPABILITIES } = await import("./catalog");
 const { createMemoryDataLayer } = await import("./data-layer");
 const { ProviderRouter } = await import("./router");
 const router = new ProviderRouter([]);
 router.get = () => ({ fetch: async () => { throw new Error("UNEXPECTED_PROVIDER_CALL"); } }) as unknown as ReturnType<typeof router.get>;
 const result=await runB2b({spec:CAPABILITIES.find(c=>c.id==="companies.search")!,input:{q:"no-such-company-ever-zzzz",storeOnly:true,confirmPaid:true},router,data:createMemoryDataLayer()});
 assert.equal(result.result.ok,true);
 if(result.result.ok) assert.deepEqual(result.result.normalized.fields.companies.value,[]);
});
