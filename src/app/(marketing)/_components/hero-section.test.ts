import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { routeNativeAsk } from "@/lib/noro-data/ai/agent-professions";

describe("marketing hero AI Native ask entry", () => {
  it("wires AiNativeAskBar and the evidence AgentGlobe into the landing hero", () => {
    const src = readFileSync(new URL("./hero-section.tsx", import.meta.url), "utf8");
    assert.match(src, /AiNativeAskBar/);
    assert.match(src, /Ask once/);
    assert.match(src, /AgentGlobe/);
    assert.match(src, /data-agent-globe/);
    assert.match(src, /onGlobePhase/);
  });

  it("routes verify intents to the live /verify surface", () => {
    const r = routeNativeAsk("Verify stripe.com");
    assert.equal(r.profession, "verify");
    assert.match(r.href, /^\/verify\?company=/);
  });

  it("routes discovery asks to Leads without inventing contacts", () => {
    const r = routeNativeAsk("Find B2B SaaS companies in France");
    assert.equal(r.profession, "discover");
    assert.match(r.href, /^\/data\/leads\?/);
  });
});
