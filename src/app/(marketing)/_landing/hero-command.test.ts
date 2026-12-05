import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { routeNativeAsk } from "@/lib/noro-data/ai/agent-professions";

describe("marketing hero ask entry", () => {
  it("routes the landing hero command through routeNativeAsk", () => {
    const src = readFileSync(new URL("./hero-command.tsx", import.meta.url), "utf8");
    assert.match(src, /routeNativeAsk/);
    const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
    assert.match(page, /<HeroCommand \/>/);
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
