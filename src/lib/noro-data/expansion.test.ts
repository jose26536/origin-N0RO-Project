import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGateway } from "./gateway";
import { createWikidataProvider } from "./providers/wikidata";
import { createWorldBankProvider } from "./providers/worldbank";
import { ProviderRouter } from "./router";
import { createMemoryStore } from "./store";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Wikidata + World Bank store-first", () => {
  it("reuses a Wikidata entity for a second customer", async () => {
    const store = createMemoryStore();
    const a = await store.createAccount("wd-a@example.com");
    await entitleTestAccount(store, a.id, "api");
    const b = await store.createAccount("wd-b@example.com");
    await entitleTestAccount(store, b.id, "api");
    const keyA = await store.issueKey(a.id, "a", ["*"]);
    const keyB = await store.issueKey(b.id, "b", ["*"]);
    const calls = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([
        createWikidataProvider({
          fetchImpl: async (url) => {
            calls.n += 1;
            if (String(url).includes("wbgetentities")) {
              return jsonResponse({
                entities: {
                  Q42: {
                    claims: {
                      P856: [{ mainsnak: { datavalue: { value: "https://douglasadams.com" } } }],
                    },
                  },
                },
              });
            }
            return jsonResponse({
              search: [
                {
                  id: "Q42",
                  label: "Douglas Adams",
                  description: "English author",
                  concepturi: "http://www.wikidata.org/entity/Q42",
                },
              ],
            });
          },
        }),
      ]),
    });
    const first = await gw.handle({
      apiKey: keyA.plaintextOnce!,
      category: "entity",
      action: "profile",
      input: { q: "Douglas Adams" },
    });
    const second = await gw.handle({
      apiKey: keyB.plaintextOnce!,
      category: "entity",
      action: "profile",
      input: { q: "Douglas Adams" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.meta.origin, "REFRESH");
    assert.equal(second.meta.origin, "STORE_HIT");
    assert.equal(calls.n, 2);
    assert.equal(first.data.id, "Q42");
    assert.equal(first.data.officialWebsite, "https://douglasadams.com");
    assert.equal(first.data.attribution, "Wikidata, CC0.");
  });

  it("reuses a World Bank indicator for a second customer", async () => {
    const store = createMemoryStore();
    const a = await store.createAccount("wb-a@example.com");
    await entitleTestAccount(store, a.id, "api");
    const b = await store.createAccount("wb-b@example.com");
    await entitleTestAccount(store, b.id, "api");
    const keyA = await store.issueKey(a.id, "a", ["*"]);
    const keyB = await store.issueKey(b.id, "b", ["*"]);
    const calls = { n: 0 };
    const gw = createGateway({
      store,
      router: new ProviderRouter([
        createWorldBankProvider({
          fetchImpl: async () => {
            calls.n += 1;
            return jsonResponse([
              { page: 1 },
              [
                {
                  indicator: { id: "SP.POP.TOTL", value: "Population, total" },
                  country: { value: "World" },
                  countryiso3code: "WLD",
                  date: "2023",
                  value: 8_000_000_000,
                },
              ],
            ]);
          },
        }),
      ]),
    });
    const first = await gw.handle({
      apiKey: keyA.plaintextOnce!,
      category: "market",
      action: "indicator",
      input: { indicator: "SP.POP.TOTL", country: "WLD" },
    });
    const second = await gw.handle({
      apiKey: keyB.plaintextOnce!,
      category: "market",
      action: "indicator",
      input: { indicator: "SP.POP.TOTL", country: "WLD" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.meta.origin, "REFRESH");
    assert.equal(second.meta.origin, "STORE_HIT");
    assert.equal(calls.n, 1);
  });
});
