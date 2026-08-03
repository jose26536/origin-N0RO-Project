import type { BlueprintPayload } from "@/lib/brain/types";
import type { ReadinessScores } from "./types";

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeReadinessScores(
  blueprint: BlueprintPayload,
): ReadinessScores {
  const businessBase = blueprint.business
    ? 55 +
      Math.min(blueprint.business.targetCustomers.length * 6, 18) +
      Math.min(blueprint.business.recommendations.length * 4, 12) -
      Math.min(blueprint.business.risks.length * 3, 12)
    : 20;

  const featureCount = blueprint.technical?.recommendedFeatures.length ?? 0;
  const integrations = blueprint.technical?.integrationNeeds.length ?? 0;
  const technology =
    45 +
    Math.min(featureCount * 4, 24) +
    Math.min((blueprint.architecture?.backendStack.length ?? 0) * 4, 16) -
    Math.min(integrations * 2, 10);

  const ux =
    40 +
    Math.min((blueprint.product?.applicationPages.length ?? 0) * 6, 30) +
    Math.min((blueprint.product?.uxRecommendations.length ?? 0) * 5, 20);

  const security = blueprint.architecture?.authentication
    ? /minimal/i.test(blueprint.architecture.authentication)
      ? 58
      : 78
    : 40;

  const scalability =
    50 +
    Math.min((blueprint.database?.tables.length ?? 0) * 3, 21) +
    Math.min((blueprint.api?.endpoints.length ?? 0) * 2, 16);

  const funding = blueprint.pricing
    ? clamp(
        48 +
          (blueprint.pricing.estimatedFixedPrice > 40000 ? 18 : 10) +
          (blueprint.business?.marketOpportunity ? 12 : 0),
      )
    : 35;

  const weeks =
    blueprint.roadmap?.phases.reduce((s, p) => s + p.durationWeeks, 0) ?? 12;
  const launch = clamp(88 - Math.max(weeks - 8, 0) * 3);

  const business = clamp(businessBase);
  const tech = clamp(technology);
  const uxScore = clamp(ux);
  const overall = clamp(
    business * 0.18 +
      tech * 0.18 +
      uxScore * 0.14 +
      security * 0.12 +
      scalability * 0.12 +
      funding * 0.14 +
      launch * 0.12,
  );

  return {
    business,
    technology: tech,
    ux: uxScore,
    security: clamp(security),
    scalability: clamp(scalability),
    funding,
    launch,
    overall,
  };
}
