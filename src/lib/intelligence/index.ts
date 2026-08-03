import type { BlueprintPayload } from "@/lib/brain/types";
import { reviewArchitecture } from "./architecture-review";
import { explainCost } from "./cost";
import { generateCtoRecommendations } from "./cto";
import { buildDependencyGraph } from "./dependencies";
import { assessBlueprintHealth } from "./health";
import { detectMissingFeatures } from "./missing";
import { computeIntelligenceReadiness } from "./readiness";
import { assessRisks } from "./risks";
import type { IntelligencePayload } from "./types";
import { validateBlueprint } from "./validator";

export type { IntelligencePayload } from "./types";

export function runIntelligence(
  blueprint: BlueprintPayload,
  options?: {
    approvedSections?: string[];
    version?: number;
  },
): IntelligencePayload {
  const validation = validateBlueprint(blueprint);
  const readiness = computeIntelligenceReadiness(blueprint, validation);
  const recommendations = generateCtoRecommendations(blueprint, validation);
  const risks = assessRisks(blueprint, validation);
  const missingFeatures = detectMissingFeatures(blueprint);
  const dependencies = buildDependencyGraph(blueprint);
  const cost = explainCost(blueprint);
  const architectureReview = reviewArchitecture(blueprint);
  const health = assessBlueprintHealth(
    blueprint,
    validation,
    readiness,
    options?.approvedSections ?? [],
    options?.version ?? 1,
  );

  return {
    projectId: blueprint.projectId,
    startupName: blueprint.startupName,
    generatedAt: new Date().toISOString(),
    validation,
    recommendations,
    risks,
    readiness,
    missingFeatures,
    dependencies,
    cost,
    architectureReview,
    health,
  };
}
