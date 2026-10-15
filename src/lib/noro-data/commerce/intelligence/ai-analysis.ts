import type { NoroDataStore } from "../../store";
import type { Explanation } from "./ai";
import { analyzeEvidence, analystModelFromEnv, type AnalystModel, type EvidenceFact, type AiAnalysis } from "../../ai/analyst";
import { launchQuotaContext, withLaunchQuota } from "../../launch-quota";

export function signalFacts(explanation: Explanation): EvidenceFact[] {
  return explanation.whatChanged.slice(0, 20).map((text, i) => ({
    id: `signal:fact:${i}`,
    kind: "SIGNAL_FACT" as const,
    source: explanation.evidenceReferences[0] ?? "NORO commerce signal",
    text,
  }));
}

/** Keeps the deterministic explanation; AI analysis is optional and metered as one Intelligence ask only when GENERATED. */
export async function explanationWithAnalysis(
  store: NoroDataStore,
  accountId: string,
  explanation: Explanation,
  model: AnalystModel | null = analystModelFromEnv(),
): Promise<Explanation & { analysis: AiAnalysis | { status: "UNAVAILABLE"; label: "AI analysis unavailable"; reason: "intelligence_plan_required" | "ai_not_enabled" } }> {
  if (!model) return { ...explanation, analysis: { status: "UNAVAILABLE", label: "AI analysis unavailable", reason: "ai_not_enabled" } };
  const quota = await launchQuotaContext(accountId, "intelligence");
  const charged = await withLaunchQuota(store, quota, async () => {
    const analysis = await analyzeEvidence({ store, accountId, question: explanation.summary, facts: signalFacts(explanation), model });
    return { ok: analysis.status === "GENERATED", analysis };
  });
  if (!charged) return { ...explanation, analysis: { status: "UNAVAILABLE", label: "AI analysis unavailable", reason: "intelligence_plan_required" } };
  if (charged.analysis.status === "GENERATED") {
    await store.recordUsage({ accountId, keyId: "launch", endpoint: "AI_ANALYSIS", provider: charged.analysis.provider, credits: 0, cogsUsd: charged.analysis.usage.estimatedCostUsd, latencyMs: 0, cacheHit: false, status: "ok" });
  }
  return { ...explanation, analysis: charged.analysis };
}
