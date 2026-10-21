import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { NextRequest } from "next/server";
import { getStore, resetStore, setStore } from "../store";
import { resetBillingMemory } from "../billing-repository";
import { entitleTestAccount } from "../test-helpers/launch-entitlement";
import {
  assertLoopbackRegistryUrl,
  assertRegistryDatabaseUrl,
  publicRegistryLicenceIds,
} from "./registry-url";
import { parseSearchInput } from "./service";
import { createMemoryRegistryRepository, fixtureCompanies } from "./memory-repository";
import { handleCompanyDataGet, handleCompanyDataSearch } from "./http";
import { lookupRegistryForVerify } from "./verify-bridge";
import { normaliseRegistryName } from "./normalize";
import { COMPANY_DATA_PRICING_DRAFT } from "./pricing-draft";
import { assertNotFabricatedMailbox, isContactStatus } from "./contact-status";
import {
  datasetPurchaseAllowed,
  getCompanyDataDataset,
  internalDatasetProvenance,
  listCompanyDataDatasets,
  NORO_CONTRACTOR_INTELLIGENCE_ID,
  publicDatasetCatalogEntry,
} from "./datasets";
import {
  handleCompanyDataDatasetGet,
  handleCompanyDataDatasetPurchase,
  handleCompanyDataDatasets,
} from "./http";

describe("company-data registry URL gate", () => {
  it("accepts loopback postgres URLs and rejects remote hosts", () => {
    assert.equal(assertLoopbackRegistryUrl("postgresql://u:p@127.0.0.1:5432/noro_registry_test").ok, true);
    assert.equal(assertLoopbackRegistryUrl("postgresql://u:p@localhost:5432/db").ok, true);
    assert.equal(assertLoopbackRegistryUrl(undefined).ok, false);
    assert.equal(assertLoopbackRegistryUrl("postgresql://u:p@db.example.com:5432/db").ok, false);
    assert.equal(assertLoopbackRegistryUrl("https://127.0.0.1/db").ok, false);
  });

  it("allows Fly private hosts only when NORO_REGISTRY_ALLOW_PRIVATE_NETWORK is set", () => {
    const off = assertRegistryDatabaseUrl("postgresql://u:p@noro-registry.internal:5432/reg", {
      allowPrivateNetwork: false,
    });
    assert.equal(off.ok, false);
    const on = assertRegistryDatabaseUrl("postgresql://u:p@noro-registry.internal:5432/reg", {
      allowPrivateNetwork: true,
    });
    assert.equal(on.ok, true);
    if (on.ok) assert.equal(on.network, "private_fly");
    const flycast = assertRegistryDatabaseUrl("postgresql://u:p@noro-registry.flycast:5432/reg", {
      allowPrivateNetwork: true,
    });
    assert.equal(flycast.ok, true);
    const publicStillBlocked = assertRegistryDatabaseUrl("postgresql://u:p@db.example.com:5432/reg", {
      allowPrivateNetwork: true,
    });
    assert.equal(publicStillBlocked.ok, false);
  });

  it("defaults commercial licence allowlist to NY + SEC", () => {
    const ids = publicRegistryLicenceIds({});
    assert.deepEqual(ids, ["us-ny-open-ny", "us-sec-edgar-public"]);
    assert.equal(publicRegistryLicenceIds({ NORO_REGISTRY_PUBLIC_LICENCE_IDS: "" }), null);
    assert.deepEqual(publicRegistryLicenceIds({ NORO_REGISTRY_PUBLIC_LICENCE_IDS: "us-ny-open-ny" }), [
      "us-ny-open-ny",
    ]);
  });
});

describe("company-data input validation", () => {
  it("rejects bulk listing and oversized pages", () => {
    assert.equal(parseSearchInput({}).ok, false);
    assert.equal(parseSearchInput({ q: "ab" }).ok, false);
    assert.equal(parseSearchInput({ q: "acme", limit: 100 }).ok, false);
    assert.equal(parseSearchInput({ q: "acme", offset: 5000 }).ok, false);
    const ok = parseSearchInput({ q: "acme", limit: 10, offset: 0 });
    assert.equal(ok.ok, true);
  });

  it("normalises legal names for registry match", () => {
    assert.equal(normaliseRegistryName("Wandering Fox Inc."), "WANDERING FOX");
  });
});

describe("company-data HTTP auth, revoke, quota, provenance", () => {
  beforeEach(() => {
    resetStore();
    resetBillingMemory();
  });

  async function setup() {
    const store = getStore();
    setStore(store);
    const account = await store.createAccount("company-data-test@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "cd-test", ["*"]);
    const repo = createMemoryRegistryRepository(fixtureCompanies());
    return { store, account, key, repo };
  }

  it("rejects missing and revoked API keys", async () => {
    const { store, account, key, repo } = await setup();
    const missing = await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=acme"),
      { store, repo },
    );
    assert.equal(missing.status, 401);

    const secret = key.plaintextOnce!;
    await store.revokeKey(account.id, key.id);
    const revoked = await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=acme", {
        headers: { authorization: `Bearer ${secret}` },
      }),
      { store, repo },
    );
    assert.equal(revoked.status, 401);
    const body = await revoked.json();
    assert.equal(body.code, "unauthorized");
  });

  it("returns provenance and empty contacts; never marks contacts verified", async () => {
    const { store, key, repo } = await setup();
    const res = await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=wandering", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      { store, repo },
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.corpus.contactFields, false);
    assert.ok(body.results.length >= 1);
    const row = body.results[0];
    assert.equal(row.contacts.length, 0);
    assert.equal(row.fieldVerification.contacts, "NOT_PRESENT");
    assert.equal(row.fieldVerification.legalName, "SOURCE_ATTRIBUTED");
    assert.ok(row.source.licenceId);
    assert.ok(row.source.sourceUrl);
  });

  it("fetches by id and 404s unknown ids", async () => {
    const { store, key, repo } = await setup();
    const hit = await handleCompanyDataGet(
      new NextRequest("http://localhost/api/v1/company-data/companies/fix-fl-1", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      "fix-fl-1",
      { store, repo },
    );
    assert.equal(hit.status, 200);
    const miss = await handleCompanyDataGet(
      new NextRequest("http://localhost/api/v1/company-data/companies/nope", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      "nope",
      { store, repo },
    );
    assert.equal(miss.status, 404);
  });

  it("enforces usage quota", async () => {
    const { store, account, key, repo } = await setup();
    // Exhaust trial free allowance (100 for api)
    const { launchQuotaContext, consumeLaunchQuota } = await import("../launch-quota");
    const { LAUNCH_OFFERS } = await import("../launch-offers");
    const ctx = await launchQuotaContext(account.id, "api");
    assert.ok(await consumeLaunchQuota(store, account.id, "api", LAUNCH_OFFERS.api.free));
    // one more should fail
    assert.equal(await consumeLaunchQuota(store, account.id, "api", 1), false);
    const res = await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=acme", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      { store, repo },
    );
    assert.equal(res.status, 429);
    void ctx;
  });

  it("verify bridge returns SINGLE_SOURCE candidates only", async () => {
    const repo = createMemoryRegistryRepository(fixtureCompanies());
    const out = await lookupRegistryForVerify({ query: "Wandering Fox Inc" }, repo);
    assert.equal(out.available, true);
    assert.ok(out.candidates.length >= 1);
    assert.equal(out.candidates[0]!.fieldStatus, "SINGLE_SOURCE");
    assert.match(out.candidates[0]!.note, /Not email/i);
  });
});

describe("company-data pricing draft", () => {
  it("keeps enterprise contact and draft-only payments flag", () => {
    assert.equal(COMPANY_DATA_PRICING_DRAFT.livePayments, false);
    assert.equal(COMPANY_DATA_PRICING_DRAFT.enterprise.contactEmail, "contact@n0ro.com");
    assert.equal(COMPANY_DATA_PRICING_DRAFT.enterprise.fromMonthlyUsd, 599);
    assert.deepEqual([...COMPANY_DATA_PRICING_DRAFT.spendOptionsUsd], [250, 500, 1500]);
    assert.equal(COMPANY_DATA_PRICING_DRAFT.nicheListings[0]?.purchaseAvailable, false);
    assert.equal(COMPANY_DATA_PRICING_DRAFT.nicheListings[0]?.monthlyUsd, 299);
  });
});

describe("N0RO Contractor Intelligence catalog", () => {
  it("lists N0RO Contractor Intelligence as the customer-facing product brand", () => {
    const listed = listCompanyDataDatasets();
    assert.ok(listed.some((d) => d.id === NORO_CONTRACTOR_INTELLIGENCE_ID));
    const ds = getCompanyDataDataset("noro-contractor-intelligence");
    assert.ok(ds);
    assert.equal(ds.title, "N0RO Contractor Intelligence");
    assert.match(ds.shortDescription, /curated directory of active home improvement contractors/i);
    assert.equal(ds.coverage.activeRecords, 13_385);
    assert.equal(ds.coverage.withOrganizationPhone, 12_983);
    assert.equal(ds.coverage.asOf, "2026-10-19");
    assert.equal(ds.pricing.monthlyUsd, 299);
    assert.equal(ds.commercial.listingReady, true);
    assert.equal(ds.commercial.paidAccessEnabled, false);
    assert.equal(ds.commercial.redistributionRightsConfirmed, false);
    assert.equal(ds.commercial.liveCheckoutEnabled, false);
    assert.equal(datasetPurchaseAllowed(ds, false), false);
    // Legacy id still resolves; brand label does not use NYC Open Data wording
    assert.equal(getCompanyDataDataset("nyc_active_home_improvement_contractor")?.title, "N0RO Contractor Intelligence");
    const pub = publicDatasetCatalogEntry(ds, false);
    assert.equal(pub.commercial.purchaseAvailable, false);
    assert.equal(pub.title, "N0RO Contractor Intelligence");
    assert.equal(pub.legal.independentlyVerified, false);
    assert.equal(pub.legal.ownsUnderlyingSourceData, false);
    assert.ok(pub.legal.attribution.length > 0);
    assert.equal(pub.legal.snapshotDate, "2026-10-19");
    // Public projection must not expose internal acquisition portal branding fields
    assert.equal("source" in pub, false);
    assert.equal("internalProvenance" in pub, false);
    assert.ok(!JSON.stringify(pub).includes("NYC Open Data"));
    const internal = internalDatasetProvenance(ds);
    assert.equal(internal.datasetId, "w7w3-xahh");
    assert.ok(ds.fields.some((f) => f.name === "business_phone" && f.availability === "paid_access_only"));
  });

  it("exposes datasets over HTTP without auth and refuses purchase", async () => {
    const list = await handleCompanyDataDatasets(
      new NextRequest("http://localhost/api/v1/company-data/datasets"),
    );
    assert.equal(list.status, 200);
    const listBody = await list.json();
    assert.equal(listBody.ok, true);
    assert.ok(listBody.datasets.length >= 1);
    assert.equal(listBody.datasets[0].title, "N0RO Contractor Intelligence");
    assert.equal(listBody.datasets[0].commercial.purchaseAvailable, false);
    assert.ok(!JSON.stringify(listBody.datasets[0]).includes("NYC Open Data"));

    const one = await handleCompanyDataDatasetGet(
      new NextRequest("http://localhost/api/v1/company-data/datasets/noro_contractor_intelligence"),
      NORO_CONTRACTOR_INTELLIGENCE_ID,
    );
    assert.equal(one.status, 200);
    const oneBody = await one.json();
    assert.equal(oneBody.dataset.title, "N0RO Contractor Intelligence");

    const buy = await handleCompanyDataDatasetPurchase(
      new NextRequest("http://localhost/api/v1/company-data/datasets/noro_contractor_intelligence/purchase", {
        method: "POST",
      }),
      NORO_CONTRACTOR_INTELLIGENCE_ID,
    );
    assert.equal(buy.status, 403);
    const buyBody = await buy.json();
    assert.equal(buyBody.code, "purchase_disabled");
  });

  it("filters search by dataset without returning phone values", async () => {
    resetStore();
    resetBillingMemory();
    const store = getStore();
    setStore(store);
    const account = await store.createAccount("contractor-intel@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "cd-ci", ["*"]);
    const repo = createMemoryRegistryRepository(fixtureCompanies());
    const res = await handleCompanyDataSearch(
      new NextRequest(
        "http://localhost/api/v1/company-data/companies?dataset=noro_contractor_intelligence&q=example",
        { headers: { authorization: `Bearer ${key.plaintextOnce}` } },
      ),
      { store, repo },
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.dataset.id, NORO_CONTRACTOR_INTELLIGENCE_ID);
    assert.equal(body.dataset.title, "N0RO Contractor Intelligence");
    assert.equal(body.dataset.phoneValuesIncluded, false);
    assert.ok(body.results.length >= 1);
    for (const row of body.results) {
      assert.equal(row.companyType, "Home Improvement Contractor");
      assert.equal(row.contacts.length, 0);
    }
  });
});

describe("contact status separation", () => {
  it("rejects fabricated mailbox verification", () => {
    assert.equal(isContactStatus("SOURCE_CONFIRMED"), true);
    assert.throws(() => assertNotFabricatedMailbox("MAILBOX_VERIFIED", false));
    assert.equal(assertNotFabricatedMailbox("MAILBOX_VERIFIED", true), "MAILBOX_VERIFIED");
  });
});
