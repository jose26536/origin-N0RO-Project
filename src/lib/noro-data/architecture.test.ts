import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ASK_NORO_AS_PRODUCT,
  architectureProduct,
  groundedAiSummary,
  productFromWorkspacePath,
  PRODUCT_ROUTE_MAP,
} from "./architecture";
import { DEMO_COMPANIES, DEMO_LABEL, isDemoId } from "./demo-story";
import { aiAssistedSequenceDraft, createCampaign, defaultSequence, listCampaigns } from "./gtm";
import { evidenceSourceCatalog } from "./source-evidence";
import { NORO_PRODUCTS } from "./products";
import { createMemoryStore } from "./store";
import { issueDataSession, parseDataSession, sessionCookieOptions } from "./account-auth";

describe("NORO AI-native product architecture", () => {
  it("keeps exactly three products and no Ask NORO product", () => {
    assert.deepEqual(
      NORO_PRODUCTS.map((p) => p.id),
      ["api", "leads", "intelligence"],
    );
    assert.equal(ASK_NORO_AS_PRODUCT, false);
    assert.equal(
      NORO_PRODUCTS.some((p) => p.nav.some((n) => /ask noro/i.test(n.label))),
      false,
    );
    assert.ok(!PRODUCT_ROUTE_MAP.leads.nav.some((n) => n.label === "Campaigns"));
    assert.ok(!PRODUCT_ROUTE_MAP.leads.nav.some((n) => n.label === "Inbox"));
    assert.ok(!PRODUCT_ROUTE_MAP.leads.nav.some((n) => n.label === "People"));
    assert.ok(PRODUCT_ROUTE_MAP.leads.nav.some((n) => n.href === "/data/leads/shopify"));
    assert.ok(PRODUCT_ROUTE_MAP.api.nav.some((n) => n.label === "Playground"));
  });

  it("maps workspace paths to a single product", () => {
    assert.equal(productFromWorkspacePath("/data/leads?tab=inbox"), "leads");
    assert.equal(productFromWorkspacePath("/data/api"), "api");
    assert.equal(productFromWorkspacePath("/data/docs"), "api");
    assert.equal(productFromWorkspacePath("/data/intelligence"), "intelligence");
    assert.equal(architectureProduct("leads").href, "/data/leads");
    assert.ok(architectureProduct("leads").value.length > 0);
  });

  it("never invents AI summaries", () => {
    const empty = groundedAiSummary({
      product: "intelligence",
      query: "cybersecurity London",
      matched: 0,
      searched: 10391,
      names: [],
      inventedRows: false,
    });
    assert.match(empty, /No stored companies/);
    const refused = groundedAiSummary({
      product: "leads",
      query: "x",
      matched: 2,
      searched: 10,
      names: ["A"],
      inventedRows: true,
    });
    assert.match(refused, /refused/);
  });

  it("labels demo content as DEMO and never as production IDs", () => {
    assert.equal(DEMO_LABEL, "DEMO");
    assert.ok(DEMO_COMPANIES.every((c) => isDemoId(c.id)));
    assert.ok(DEMO_COMPANIES.every((c) => c.people.every((p) => p.verified === false)));
  });

  it("keeps campaigns draft without a sender", async () => {
    const store = createMemoryStore();
    const account = await store.createAccount("gtm@example.com");
    const campaign = await createCampaign(store, account.id, { name: "Outbound" });
    assert.equal(campaign.senderConnected, false);
    assert.equal(campaign.status, "DRAFT");
    assert.deepEqual(
      defaultSequence().map((s) => s.type),
      ["email", "wait", "email"],
    );
    const drafted = aiAssistedSequenceDraft("Northgate Cyber");
    assert.match(drafted[0]!.body, /\{\{first_name\}\}/);
    assert.match(drafted[0]!.body, /does not invent/);
    assert.equal(drafted.some((s) => s.type === "wait"), true);
    const listed = await listCampaigns(store, account.id);
    assert.equal(listed.length, 1);
  });

  it("does not treat API keys as live proof", () => {
    const cards = evidenceSourceCatalog({
      APOLLO_API_KEY: "present",
      CORESIGNAL_API_KEY: "present",
    });
    assert.ok(cards.every((c) => c.credentialIsNotProof === true));
    assert.ok(cards.some((c) => c.id === "sec-edgar"));
    const apollo = cards.find((c) => c.id === "apollo" || c.name === "Apollo" || c.name === "apollo");
    if (apollo?.credentialPresent) {
      assert.notEqual(apollo.status, "LIVE");
    }
    assert.ok(cards.some((c) => /brave/i.test(c.id) || /brave/i.test(c.name)));
    assert.ok(cards.some((c) => /news/i.test(c.id) || /news/i.test(c.name)));
    assert.ok(cards.some((c) => /alpha/i.test(c.id) || /alpha/i.test(c.name)));
  });

  it("issues a 30-day path=/ session cookie", () => {
    const token = issueDataSession("acct_session");
    assert.equal(parseDataSession(token), "acct_session");
    const opts = sessionCookieOptions();
    assert.equal(opts.httpOnly, true);
    assert.equal(opts.sameSite, "lax");
    assert.equal(opts.path, "/");
    assert.equal(opts.maxAge, 60 * 60 * 24 * 30);
  });
});
