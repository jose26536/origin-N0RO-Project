import assert from "node:assert/strict";
import { test } from "node:test";
import { productAiWorkflow } from "./product-workflows";
import { aiNativeRuntimeStatus, resetAiNativeRuntimeStatusCache } from "./runtime-status";

test("runtime status never exposes secrets and caches by env fingerprint", () => {
  resetAiNativeRuntimeStatusCache();
  const a = aiNativeRuntimeStatus({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-secret", NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(a.analysisEnabled, true);
  assert.equal(a.model, "gpt-4o-mini");
  assert.deepEqual(a.pillars, { frigade: "product_workflows", audun: "agent_orchestration", bernard: "evidence_provenance" });
  assert.ok(!JSON.stringify(a).includes("sk-secret"));
  const b = aiNativeRuntimeStatus({ NORO_AI_ANALYSIS_ENABLED: "1", OPENAI_API_KEY: "sk-secret", NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(a, b, "same env fingerprint returns cached object");
  resetAiNativeRuntimeStatusCache();
  const off = aiNativeRuntimeStatus({} as NodeJS.ProcessEnv);
  assert.equal(off.analysisEnabled, false);
  assert.equal(off.provider, null);
});

test("Frigade product workflows surface next incomplete step and Bernard/Audun pillars", () => {
  const guest = productAiWorkflow("intelligence", null);
  assert.equal(guest.pillar, "frigade");
  assert.equal(guest.complete, false);
  assert.match(guest.nextLabel, /Sign in/i);
  assert.ok(guest.steps.every(s => !s.done));

  const active = productAiWorkflow("intelligence", {
    account: { id: "a1" },
    launchUsage: { intelligence: { used: 1, limit: 50, remaining: 49, period: "month" } },
    usage: [
      { endpoint: "ASK_RUNS", status: "ok" },
      { endpoint: "AI_ANALYSIS", status: "ok" },
    ],
    keys: [],
    aiNative: { analysisEnabled: true, provider: "openai", model: "gpt-4o-mini", pricedModels: ["gpt-4o-mini"], pillars: { frigade: "product_workflows", audun: "agent_orchestration", bernard: "evidence_provenance" } },
  });
  assert.equal(active.complete, true);
  assert.equal(active.nextLabel, "Ask NORO AI");

  const verify = productAiWorkflow("verify", { account: { id: "a1" }, launchUsage: { intelligence: { used: 0, limit: 50, remaining: 50, period: "month" } }, usage: [], keys: [] });
  assert.equal(verify.pillar, "bernard");
  assert.match(verify.nextLabel, /Analyze a verified company/i);

  const commerce = productAiWorkflow("commerce", null);
  assert.equal(commerce.pillar, "bernard");
  assert.match(commerce.nextHref, /commerce\/signals/);

  const missions = productAiWorkflow("missions", {
    account: { id: "a1" },
    launchUsage: { leads: { used: 0, limit: 100, remaining: 100, period: "month" } },
    usage: [],
    keys: [],
  });
  assert.equal(missions.pillar, "audun");
  assert.match(missions.nextLabel, /Approve a mission plan/i);

  const api = productAiWorkflow("api", {
    account: { id: "a1" },
    launchUsage: { api: { used: 0, limit: 1000, remaining: 1000, period: "month" } },
    keys: [{ revokedAt: null }],
    usage: [],
  });
  assert.match(api.nextLabel, /evidence ask/i);
});
