import type { NoroDataStore } from "./store";
import type { NoroProductId } from "./types";
import { askNoro } from "./owned-network/agents/ask";
import { recordResearchOutcome } from "./owned-network/agents/research-memory";
import { chargeCompaniesOnce, launchQuotaContext } from "./launch-quota";
import { analyzeEvidence, analystModelFromEnv, factsFromAsk, type AiAnalysis, type AnalystModel, type EvidenceFact } from "./ai/analyst";

export type LaunchAskOptions = {
  extraFacts?: EvidenceFact[];
  model?: AnalystModel | null;
  blocked?: { code?: "account_paused" | "rate_limited" | "plan_limit" };
  /** Meter only when AI analysis is GENERATED; refunds the ask otherwise. */
  chargeOnlyWithAnalysis?: boolean;
  /**
   * Skip owned-graph search and analyse only `extraFacts`.
   * Used by Verify → AI so registry re-read + analysis does not pay for a second retrieval.
   */
  evidenceOnly?: boolean;
};

const UNAVAILABLE = (reason: Extract<AiAnalysis, { status: "UNAVAILABLE" }>["reason"]): AiAnalysis => ({
  status: "UNAVAILABLE",
  label: "AI analysis unavailable",
  reason,
});

type AskResult = Awaited<ReturnType<typeof askNoro>>;

/** Minimal ask shape when evidence-only mode skips graph retrieval. */
function evidenceOnlyAsk(text: string, product: NoroProductId, requestId?: string): AskResult {
  return {
    brain: {
      synthesis: "Analysis grounded in the supplied evidence facts only — no additional graph retrieval ran.",
      findings: [],
      outcome: undefined,
      memory: undefined,
      errors: [],
      requestId: requestId ?? null,
      provider: "noro-store",
      providerCalls: 0,
      provenance: [],
      availability: { research: "EMPTY", paidAcquisition: { STATUS: "BLOCKED", PROVIDER_REQUIRED: "YES", reason: "Evidence-only analysis; no graph retrieval" } },
      version: "evidence-only",
      intent: { kind: "company_intelligence", objective: text, criteria: {}, requestedOutput: "analysis", understood: true },
      STATUS: "EMPTY",
    },
    interpreted: { product, q: text, limit: 0, filters: {}, ranking: [], actions: [] },
    filters: {},
    results: [],
    rejected: 0,
    storeFirst: true as const,
    inventedRows: false as const,
    product,
    session: { id: "evidence-only", product, plan: null, hits: [], turns: [{ role: "user", text, at: new Date().toISOString() }] },
    coverage: { canonicalCompanies: 0, searched: 0, candidates: 0, matched: 0, rejected: 0 },
    pendingActions: [],
    people: undefined,
  } as unknown as AskResult;
}

export async function launchAsk(store: NoroDataStore, accountId: string, text: string, product: NoroProductId, requestId?: string, options: LaunchAskOptions = {}) {
  const block = (code: "account_paused" | "rate_limited" | "plan_limit") => { if (options.blocked) options.blocked.code = code; return null; };
  const account = await store.getAccount(accountId);
  if (!account || account.killSwitch) return block("account_paused");
  if (await store.hitRateLimit(`launch-ask:${accountId}`, 20)) return block("rate_limited");
  const model = options.model === undefined ? analystModelFromEnv() : options.model;
  // AI-only requests with no model: fail closed before quota reservation (and before graph work when evidence-only).
  if (options.chargeOnlyWithAnalysis && !model) {
    const facts = options.extraFacts ?? [];
    const asked = options.evidenceOnly
      ? evidenceOnlyAsk(text, product, requestId)
      : await askNoro({ sessionId: accountId, accountId, requestId, text, product, refine: false });
    const evidenceFacts = [...facts, ...(options.evidenceOnly ? [] : factsFromAsk(asked))];
    return {
      ...asked,
      summary: asked.brain.synthesis,
      summaryKind: "DETERMINISTIC_EVIDENCE_SUMMARY" as const,
      analysis: UNAVAILABLE("ai_not_enabled"),
      evidenceFacts,
      uncertainty: "Coverage is limited to stored records. A match is not proof of financial health, current hiring or buying intent. Conflicts and missing evidence are shown per company.",
      charged: false,
    };
  }
  const quota = await launchQuotaContext(accountId, product);
  const remaining = Math.max(0, quota.limit - await store.quotaUsed(quota.bucket));
  if (remaining === 0) return block("plan_limit");
  const reserved = product === "leads" ? 0 : 1;
  if (reserved && !await store.adjustQuota(quota.bucket, reserved, quota.limit)) return block("plan_limit");
  const billed = reserved;
  let leadsCharge: Awaited<ReturnType<typeof chargeCompaniesOnce>> = null, refunded = false;
  try {
    const asked = options.evidenceOnly
      ? evidenceOnlyAsk(text, product, requestId)
      : await askNoro({ sessionId: accountId, accountId, requestId, text, product, refine: false, maxResults: product === "leads" ? remaining : undefined });
    if (!options.evidenceOnly && product === "leads") {
      asked.results = asked.results.slice(0, remaining);
      asked.coverage.matched = asked.results.length;
      // Do not expose unmetered results through the internal conversation object.
      asked.session.hits = asked.results;
      leadsCharge = await chargeCompaniesOnce(store, quota, asked.results.map(r => r.id));
      if (!leadsCharge) return block("plan_limit");
    }
    const summary = asked.brain.synthesis;
    const facts = [...(options.extraFacts ?? []), ...(options.evidenceOnly ? [] : factsFromAsk(asked))];
    // Skip provider path entirely when AI is disabled — no daily AI quota touches.
    const analysis = model
      ? await analyzeEvidence({ store, accountId, question: text, facts, model })
      : UNAVAILABLE("ai_not_enabled");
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
