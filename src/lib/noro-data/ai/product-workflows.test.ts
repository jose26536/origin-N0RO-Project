import assert from "node:assert/strict";
import { test } from "node:test";
import { productAiWorkflow, productOperatingBrief } from "./product-workflows";
import { aiNativeRuntimeStatus, resetAiNativeRuntimeStatusCache } from "./runtime-status";

test("runtime status never exposes secrets and caches by env fingerprint", () => {
  resetAiNativeRuntimeStatusCache();
  const a = aiNativeRuntimeStatus({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-secret", NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(a.analysisEnabled, true);
  assert.equal(a.model, "gpt-4o-mini");
  assert.deepEqual(a.modes, { activation: "product_readiness", orchestration: "mission_control", evidence: "grounded_analysis" });
  assert.ok(!JSON.stringify(a).includes("sk-secret"));
  assert.ok(!JSON.stringify(a).toLowerCase().includes("frigade"));
  assert.ok(!JSON.stringify(a).toLowerCase().includes("audun"));
  assert.ok(!JSON.stringify(a).toLowerCase().includes("bernard"));
  const b = aiNativeRuntimeStatus({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-secret", NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(a, b, "same env fingerprint returns cached object");
  resetAiNativeRuntimeStatusCache();
  const off = aiNativeRuntimeStatus({} as NodeJS.ProcessEnv);
  assert.equal(off.analysisEnabled, false);
  assert.equal(off.provider, null);
});

test("operating briefs use N0RO modes and expose next action without third-party names", () => {
  const guest = productOperatingBrief("intelligence", null);
  assert.equal(guest.mode, "activation");
  assert.equal(guest.readiness.complete, false);
  assert.match(guest.next.label, /Sign in/i);
  assert.ok(guest.attention.some(a => a.id === "auth"));
  const blob = JSON.stringify(guest).toLowerCase();
  assert.ok(!blob.includes("frigade"));
  assert.ok(!blob.includes("audun"));
  assert.ok(!blob.includes("bernard"));

  const active = productOperatingBrief("intelligence", {
    account: { id: "a1" },
    launchUsage: { intelligence: { used: 1, limit: 50, remaining: 49, period: "month" } },
    usage: [
      { endpoint: "ASK_RUNS", status: "ok" },
      { endpoint: "AI_ANALYSIS", status: "ok" },
    ],
    keys: [],
    aiNative: { analysisEnabled: true, provider: "openai", model: "gpt-4o-mini", pricedModels: ["gpt-4o-mini"], modes: { activation: "product_readiness", orchestration: "mission_control", evidence: "grounded_analysis" } },
  });
  assert.equal(active.readiness.complete, true);
  assert.match(active.next.label, /Ask the graph/i);

  const verify = productOperatingBrief("verify", { account: { id: "a1" }, launchUsage: { intelligence: { used: 0, limit: 50, remaining: 50, period: "month" } }, usage: [], keys: [] });
  assert.equal(verify.mode, "evidence");
  assert.match(verify.next.label, /Verify a company/i);

  const commerce = productOperatingBrief("commerce", null);
  assert.equal(commerce.mode, "evidence");
  assert.match(commerce.next.href, /commerce\/signals/);

  const missions = productOperatingBrief("missions", {
    account: { id: "a1" },
    launchUsage: { leads: { used: 0, limit: 100, remaining: 100, period: "month" } },
    usage: [],
    keys: [],
  });
  assert.equal(missions.mode, "orchestration");
  assert.match(missions.next.label, /Mission Control/i);

  const api = productOperatingBrief("api", {
    account: { id: "a1" },
    launchUsage: { api: { used: 0, limit: 1000, remaining: 1000, period: "month" } },
    keys: [{ revokedAt: null }],
    usage: [],
  });
  assert.match(api.next.label, /playground/i);

  // Compatibility wrapper still returns steps for progress consumers.
  const compat = productAiWorkflow("leads", null);
  assert.equal(compat.pillar, "activation");
  assert.ok(compat.steps.length >= 3);
});
