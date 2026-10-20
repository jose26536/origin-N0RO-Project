import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_PROFESSIONS,
  professionForPhase,
  routeNativeAsk,
} from "./agent-professions";

test("seven professions cover Getlead-style funnel without inventing contacts", () => {
  assert.equal(AGENT_PROFESSIONS.length, 7);
  assert.deepEqual(
    AGENT_PROFESSIONS.map((p) => p.id),
    ["icp", "discover", "verify", "qualify", "draft", "campaign", "track"],
  );
  for (const p of AGENT_PROFESSIONS) {
    assert.ok(p.boundary.length > 10, p.id);
    assert.ok(p.noroDoes.length > 10, p.id);
    assert.ok(["live", "draft_only", "gated"].includes(p.status), p.id);
  }
  assert.equal(AGENT_PROFESSIONS.find((p) => p.id === "campaign")?.status, "gated");
  assert.equal(AGENT_PROFESSIONS.find((p) => p.id === "draft")?.status, "draft_only");
});

test("professionForPhase groups by agent loop", () => {
  assert.deepEqual(
    professionForPhase("understand").map((p) => p.id),
    ["icp"],
  );
  assert.ok(professionForPhase("apply").some((p) => p.id === "track"));
});

test("routeNativeAsk routes verify / domain / leads / signals / default", () => {
  assert.equal(routeNativeAsk("").profession, "icp");
  assert.equal(routeNativeAsk("").href, "/data/intelligence");

  const verify = routeNativeAsk("Verify stripe.com legal name");
  assert.equal(verify.profession, "verify");
  assert.match(verify.href, /^\/verify\?company=/);
  assert.match(verify.href, /stripe\.com/);
  assert.doesNotMatch(verify.href, /Verify%20stripe/);
  assert.equal(decodeURIComponent(new URL(verify.href, "http://x").searchParams.get("company") ?? ""), "stripe.com");

  const domain = routeNativeAsk("https://notion.so/pricing");
  assert.equal(domain.profession, "qualify");
  assert.match(domain.href, /\/data\/intelligence\?q=/);
  assert.match(decodeURIComponent(domain.href), /notion\.so/);

  const leads = routeNativeAsk("Find companies for outbound ICP in France");
  assert.equal(leads.profession, "discover");
  assert.match(leads.href, /^\/data\/leads\?q=/);

  const saas = routeNativeAsk("Find B2B SaaS companies in France");
  assert.equal(saas.profession, "discover");
  assert.match(saas.href, /^\/data\/leads\?q=/);

  const signals = routeNativeAsk("Watch signal changes on fintech");
  assert.equal(signals.profession, "track");
  assert.match(signals.href, /tab=signals/);

  const ask = routeNativeAsk("What evidence do you have on Siemens?");
  assert.equal(ask.profession, "icp");
  assert.match(ask.href, /^\/data\/intelligence\?q=/);
});

test("routeNativeAsk never points at a fake send endpoint", () => {
  const cold = routeNativeAsk("Start a cold email campaign");
  assert.ok(!/smtp|send|mailbox/i.test(cold.href));
  assert.ok(cold.href.startsWith("/data/"));
});
