import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryStore } from "./store";
import {
  ABSOLUTE_MINIMUM_MARGIN_PCT,
  commercialSourceCatalog,
  commercialSourceState,
  INTELLIGENCE_PLANS,
  isNoroProductId,
  NORO_PRODUCTS,
  quoteCustomerPrice,
  quoteLeadResult,
} from "./products";
import { applyIntelligenceSubscription } from "./billing";
import { getStore, resetStore } from "./store";

describe("NORO three-product commercialization", () => {
  it("keeps three distinct product surfaces and one shared account", async () => {
    assert.deepEqual(
      NORO_PRODUCTS.map((p) => p.id),
      ["api", "leads", "intelligence"],
    );
    assert.equal(isNoroProductId("api"), true);
    assert.equal(isNoroProductId("crm"), false);
    const store = createMemoryStore();
    const account = await store.createAccount("three@example.com");
    assert.equal(account.preferredProduct, null);
    assert.equal(account.intelligencePlan, "trial");
    await store.setPreferredProduct(account.id, "leads");
    const list = await store.createSavedList(account.id, "Pipeline", "leads");
    const withItem = await store.addSavedListItem(account.id, list.id, {
      kind: "company",
      entityId: "openai.com",
      payload: { name: "OpenAI" },
    });
    assert.equal(withItem?.items.length, 1);
    const lists = await store.listSavedLists(account.id, "leads");
    assert.equal(lists[0]?.name, "Pipeline");
  });

  it("never prices below the 50% floor and keeps value prices above cost x2", () => {
    const cheap = quoteCustomerPrice({ configuredPriceUsd: 0.15, providerCostUsd: 0.04 });
    assert.equal(cheap.belowFloor, false);
    assert.ok((cheap.grossMarginPercent ?? 0) + 1e-12 >= ABSOLUTE_MINIMUM_MARGIN_PCT / 100);
    assert.ok(cheap.customerPriceUsd >= 0.15);
    const floor = quoteCustomerPrice({ configuredPriceUsd: 0.01, providerCostUsd: 0.04 });
    assert.ok(floor.customerPriceUsd + 1e-12 >= 0.04 / 0.5);
    const lead = quoteLeadResult("contact_enrichment", 0.04);
    assert.ok(lead.customerPriceUsd >= 0.2);
  });

  it("does not mark TikTok/X/Reddit/Meta as Available", () => {
    const catalog = commercialSourceCatalog({
      APOLLO_API_KEY: "",
      CORESIGNAL_API_KEY: "",
    });
    for (const row of catalog.filter((r) => /^(tiktok|x|reddit|meta_)/.test(r.source))) {
      assert.notEqual(row.state, "Available");
    }
    assert.equal(
      commercialSourceState({
        availability: "DISABLED",
        status: "DEFERRED",
        commercialUseStatus: "deferred",
        credentialStatus: "not_applicable",
      }),
      "Deferred",
    );
  });

  it("configures intelligence plans without hard-coded scattered prices", () => {
    assert.deepEqual(
      INTELLIGENCE_PLANS.map((p) => p.id),
      ["trial", "pro", "business", "enterprise"],
    );
    assert.equal(INTELLIGENCE_PLANS.every((p) => p.kind === "ASSUMPTION"), true);
  });

  it("applies TEST intelligence subscriptions onto the shared account", async () => {
    resetStore();
    const store = getStore();
    const account = await store.createAccount("intel-plan@example.com");
    const first = await applyIntelligenceSubscription({
      stripeEventId: "sub_test_intel_1",
      accountId: account.id,
      planId: "pro",
    });
    assert.equal(first.ok, true);
    const after = await store.getAccount(account.id);
    assert.equal(after?.intelligencePlan, "pro");
    const dup = await applyIntelligenceSubscription({
      stripeEventId: "sub_test_intel_1",
      accountId: account.id,
      planId: "pro",
    });
    assert.equal(dup.ok && dup.duplicate, true);
  });
});
