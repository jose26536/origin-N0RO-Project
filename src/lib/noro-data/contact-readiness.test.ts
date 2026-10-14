import { entitleTestAccount } from "./test-helpers/launch-entitlement";
/**
 * CONTACT_DATA_PRODUCTION_READINESS — mainline commercial contact path.
 * No paid provider calls. No Apollo/Coresignal network. No email send.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CAPABILITIES } from "./catalog";
import { createGateway } from "./gateway";
import { ProviderRouter } from "./router";
import { createMemoryStore } from "./store";
import type { DataProvider, ProviderFetchResult } from "./types";

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

function countingApollo(counter: { n: number }): DataProvider {
  return {
    id: "apollo",
    capabilityId: "people.search",
    supports: (action) =>
      action === "people.search" ||
      action === "people.enrich" ||
      action === "contacts.enrich" ||
      action === "search",
    estimateCost: () => ({ amountUsd: 0.01, kind: "ASSUMPTION", note: "paid" }),
    async fetch(): Promise<ProviderFetchResult> {
      counter.n += 1;
      return {
        ok: true,
        normalized: {
          entityType: "person",
          fields: { people: raw([{ name: "Should Not Appear", email: "paid@example.com" }]) },
        },
        costUsd: 0.01,
        cached: false,
      };
    },
  };
}

describe("CONTACT_DATA_PRODUCTION_READINESS (mainline, no paid calls)", () => {
  it("catalog advertises people/contacts as on-demand / not bulk dump", () => {
    const search = CAPABILITIES.find((c) => c.id === "people.search");
    const enrich = CAPABILITIES.find((c) => c.id === "contacts.enrich");
    assert.ok(search);
    assert.ok(enrich);
    assert.match(search!.summary.toLowerCase(), /on demand|store-first|not a bulk/);
    assert.equal(enrich!.commerciallyRedistributable, false);
    assert.ok(
      CAPABILITIES.some((c) => c.id === "leads.search"),
      "leads.search must remain catalogued",
    );
  });

  it("contacts.enrich without confirmPaid does not call Apollo", async () => {
    const counter = { n: 0 };
    const store = createMemoryStore();
    const account = await store.createAccount("contact-ready@example.com");
    await entitleTestAccount(store, account.id, "api");
    const issued = await store.issueKey(account.id, "contact", ["*"]);
    const gw = createGateway({
      store,
      router: new ProviderRouter([countingApollo(counter)]),
    });
    const res = await gw.handle({
      apiKey: issued.plaintextOnce!,
      category: "contacts",
      action: "enrich",
      input: { q: "ceo@acme.example" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(counter.n, 0, "paid provider must not be called without confirmPaid");
    assert.equal(res.data?.confirmRequired, true);
    assert.equal(res.data?.guessed, false);
    assert.equal(res.meta.creditsCharged, 0);
  });

  it("unauthorized contact/leads routes fail closed without inventing contacts", async () => {
    const counter = { n: 0 };
    const gw = createGateway({
      store: createMemoryStore(),
      router: new ProviderRouter([countingApollo(counter)]),
    });
    for (const [category, action] of [
      ["people", "search"],
      ["contacts", "enrich"],
      ["leads", "search"],
    ] as const) {
      const res = await gw.handle({ category, action, input: { q: "test" } });
      assert.equal(res.ok, false);
      assert.equal(res.code, "unauthorized");
    }
    assert.equal(counter.n, 0);
  });
});
