import type { NoroDataStore } from "./store";
import type { NoroProductId } from "./types";
import { askNoro } from "./owned-network/agents/ask";
import { recordResearchOutcome } from "./owned-network/agents/research-memory";
import { chargeCompaniesOnce, launchQuotaContext } from "./launch-quota";
import { analyzeEvidence, analystModelFromEnv, factsFromAsk, type AnalystModel, type EvidenceFact } from "./ai/analyst";

export async function launchAsk(store: NoroDataStore, accountId: string, text: string, product: NoroProductId, requestId?: string, options: { extraFacts?: EvidenceFact[]; model?: AnalystModel | null; blocked?: { code?: "account_paused" | "rate_limited" | "plan_limit" }; chargeOnlyWithAnalysis?: boolean } = {}) {
  const block = (code: "account_paused" | "rate_limited" | "plan_limit") => { if (options.blocked) options.blocked.code = code; return null; };
  const account = await store.getAccount(accountId);
  if (!account || account.killSwitch) return block("account_paused");
  if (await store.hitRateLimit(`launch-ask:${accountId}`, 20)) return block("rate_limited");
  const quota = await launchQuotaContext(accountId, product);
  const remaining = Math.max(0, quota.limit - await store.quotaUsed(quota.bucket));
  if (remaining === 0) return block("plan_limit");
  const reserved = product === "leads" ? 0 : 1;
  if (reserved && !await store.adjustQuota(quota.bucket, reserved, quota.limit)) return block("plan_limit");
  const billed = reserved;
  let leadsCharge: Awaited<ReturnType<typeof chargeCompaniesOnce>> = null, refunded = false;
  try {
    const asked = await askNoro({ sessionId: accountId, accountId, requestId, text, product, refine: false, maxResults: product === "leads" ? remaining : undefined });
    if (product === "leads") {
      asked.results = asked.results.slice(0, remaining);
      asked.coverage.matched = asked.results.length;
      // Do not expose unmetered results through the internal conversation object.
      asked.session.hits = asked.results;
      leadsCharge = await chargeCompaniesOnce(store, quota, asked.results.map(r => r.id));
      if (!leadsCharge) return block("plan_limit");
    }
    const summary = asked.brain.synthesis;
    const facts = [...(options.extraFacts ?? []), ...factsFromAsk(asked)];
    const analysis = await analyzeEvidence({ store, accountId, question: text, facts, model: options.model === undefined ? analystModelFromEnv() : options.model });
    const answer = { ...asked, summary, summaryKind: "DETERMINISTIC_EVIDENCE_SUMMARY" as const, analysis, evidenceFacts: facts, uncertainty: "Coverage is limited to stored records. A match is not proof of financial health, current hiring or buying intent. Conflicts and missing evidence are shown per company." };
    if (options.chargeOnlyWithAnalysis && analysis.status !== "GENERATED") {
      refunded = true;
      if (billed && !await store.adjustQuota(quota.bucket, -billed, quota.limit)) throw new Error("quota_refund_failed");
      await leadsCharge?.refund();
      return { ...answer, charged: false };
    }
    await store.recordUsage({ accountId, keyId: "launch", endpoint: product === "leads" ? "LEADS_RUNS" : product === "api" ? "API_RUNS" : "ASK_RUNS", provider: "noro-store", credits: 0, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok", origin: "STORE_HIT", errorCode: asked.results.length ? undefined : "empty_result" });
    const { countTrialUsage } = await import("./launch-funnel");
    await countTrialUsage(accountId, product, product === "leads" ? leadsCharge?.charged ?? 0 : 1);
    if (asked.brain.outcome) {
      try {
        const id = await recordResearchOutcome(store, accountId, asked.brain.outcome);
        asked.brain.memory = { STATUS: `RECORDED:${id}` };
      } catch {
        // An observed result remains truthful when the existing persistence adapter is unavailable.
        asked.brain.memory = { STATUS: "BLOCKED" };
        asked.brain.errors.push({ code: "outcome_memory_unavailable" });
      }
    }
    if (analysis.status === "GENERATED") await store.recordUsage({ accountId, keyId: "launch", endpoint: "AI_ANALYSIS", provider: analysis.provider, credits: 0, cogsUsd: analysis.usage.estimatedCostUsd, latencyMs: 0, cacheHit: false, status: "ok" });
    return { ...answer, charged: true };
  } catch (error) {
    if (refunded) throw error;
    if (billed && !await store.adjustQuota(quota.bucket, -billed, quota.limit)) throw new Error("quota_refund_failed");
    await leadsCharge?.refund();
    throw error;
  }
}
