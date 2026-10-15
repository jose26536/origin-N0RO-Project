import { MODEL_PRICES, analystModelFromEnv } from "./analyst";

export type AiNativeRuntimeStatus = {
  /** True when the process can call a priced AI analysis model. Never exposes key material. */
  analysisEnabled: boolean;
  provider: string | null;
  model: string | null;
  pricedModels: string[];
  /** Pillar map: Frigade = product workflows, Audun = agent orchestration, Bernard = evidence provenance. */
  pillars: {
    frigade: "product_workflows";
    audun: "agent_orchestration";
    bernard: "evidence_provenance";
  };
};

let cached: { key: string; value: AiNativeRuntimeStatus } | null = null;

/** Process-local cache so every console snapshot does not re-parse env. */
export function aiNativeRuntimeStatus(env: NodeJS.ProcessEnv = process.env): AiNativeRuntimeStatus {
  const key = `${env.NORO_AI_ANALYSIS_ENABLED ?? ""}|${env.NORO_AI_ANALYSIS_MODEL ?? ""}|${env.OPENAI_API_KEY ? "1" : "0"}|${env.NODE_ENV ?? ""}|${env.NODE_TEST_CONTEXT ?? ""}`;
  if (cached?.key === key) return cached.value;
  const model = analystModelFromEnv(env);
  const value: AiNativeRuntimeStatus = {
    analysisEnabled: Boolean(model),
    provider: model?.provider ?? null,
    model: model?.model ?? null,
    pricedModels: Object.keys(MODEL_PRICES),
    pillars: { frigade: "product_workflows", audun: "agent_orchestration", bernard: "evidence_provenance" },
  };
  cached = { key, value };
  return value;
}

export function resetAiNativeRuntimeStatusCache() {
  cached = null;
}
