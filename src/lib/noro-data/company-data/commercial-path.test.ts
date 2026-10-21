/**
 * Minimum commercial path in test mode — no live Stripe, no FL exposure.
 */
import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { NextRequest } from "next/server";
import { getStore, resetStore, setStore } from "../store";
import { resetBillingMemory } from "../billing-repository";
import { entitleTestAccount } from "../test-helpers/launch-entitlement";
import { createMemoryRegistryRepository, fixtureCompanies } from "./memory-repository";
import {
  handleCompanyDataSearch,
  handleCompanyDataDatasetPurchase,
  handleCompanyDataDatasets,
} from "./http";
import { COMPANY_DATA_PRICING_DRAFT } from "./pricing-draft";
import { NORO_CONTRACTOR_INTELLIGENCE_ID } from "./datasets";
import { billingStatus } from "../billing";

describe("commercial API path (test mode)", () => {
  beforeEach(() => {
    resetStore();
    resetBillingMemory();
  });

  async function setup() {
    const store = getStore();
    setStore(store);
    const account = await store.createAccount("paid-path@example.com");
    await entitleTestAccount(store, account.id, "api");
    const key = await store.issueKey(account.id, "commercial", ["company-data", "*"]);
    const repo = createMemoryRegistryRepository(fixtureCompanies());
    return { store, account, key, repo };
  }

  it("customer with API key receives searchable results with provenance", async () => {
    const { key, repo } = await setup();
    const res = await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=wandering", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      { repo },
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.results.length >= 1);
    assert.ok(body.results[0].source.licenceId);
    assert.ok(body.results[0].source.sourceUrl);
    assert.ok(body.results[0].source.snapshotDate || body.results[0].source.updatedAt);
  });

  it("records usage for authenticated search", async () => {
    const { store, account, key, repo } = await setup();
    await handleCompanyDataSearch(
      new NextRequest("http://localhost/api/v1/company-data/companies?q=wandering", {
        headers: { authorization: `Bearer ${key.plaintextOnce}` },
      }),
      { store, repo },
    );
    const usage = await store.listUsage(account.id);
    assert.ok(usage.some((u) => u.endpoint === "company-data.search" && u.status === "ok"));
  });

  it("keeps dataset purchase and live payments disabled", async () => {
    assert.equal(COMPANY_DATA_PRICING_DRAFT.livePayments, false);
    const datasets = await handleCompanyDataDatasets(
      new NextRequest("http://localhost/api/v1/company-data/datasets"),
    );
    const catalog = await datasets.json();
    assert.equal(catalog.commercial.livePayments, false);

    const purchase = await handleCompanyDataDatasetPurchase(
      new NextRequest("http://localhost/api/v1/company-data/datasets/x/purchase", {
        method: "POST",
      }),
      NORO_CONTRACTOR_INTELLIGENCE_ID,
    );
    assert.equal(purchase.status, 403);
    const body = await purchase.json();
    assert.equal(body.code, "purchase_disabled");
  });

  it("does not enable live Stripe checkout without explicit flag", () => {
    const prevKey = process.env.STRIPE_SECRET_KEY;
    const prevFlag = process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    process.env.STRIPE_SECRET_KEY = "sk_test_noro_dummy";
    delete process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    const status = billingStatus();
    assert.equal(status.live, false);
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevFlag === undefined) delete process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED;
    else process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED = prevFlag;
  });
});
