import type { BlueprintPayload } from "@/lib/brain/types";
import type { ReadinessScores, ValidationReport } from "./types";

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeIntelligenceReadiness(
  blueprint: BlueprintPayload,
  validation: ValidationReport,
): ReadinessScores {
  const business = clamp(
    (blueprint.business
      ? 50 +
        Math.min((blueprint.business.targetCustomers.length || 0) * 6, 18) +
        Math.min((blueprint.business.recommendations.length || 0) * 4, 12) -
        Math.min((blueprint.business.risks.length || 0) * 3, 15)
      : 18) -
      validation.issues.filter(
        (i) => !i.passed && i.sections.includes("business"),
      ).length *
        4,
  );

  const technology = clamp(
    40 +
      Math.min((blueprint.technical?.recommendedFeatures.length ?? 0) * 4, 24) +
      Math.min((blueprint.architecture?.backendStack.length ?? 0) * 5, 15) -
      Math.min((blueprint.technical?.integrationNeeds.length ?? 0) * 2, 10),
  );

  const ux = clamp(
    38 +
      Math.min((blueprint.product?.applicationPages.length ?? 0) * 6, 30) +
      Math.min((blueprint.product?.uxRecommendations.length ?? 0) * 5, 20),
  );

  const architecture = clamp(
    42 +
      Math.min((blueprint.architecture?.technicalStack.length ?? 0) * 5, 20) +
      Math.min((blueprint.architecture?.folderStructure.length ?? 0) * 2, 10) -
      validation.issues.filter(
        (i) => !i.passed && i.code.includes("ARCH"),
      ).length *
        8,
  );

  const database = clamp(
    40 +
      Math.min((blueprint.database?.tables.length ?? 0) * 5, 30) +
      Math.min((blueprint.database?.relationships.length ?? 0) * 3, 15) +
      Math.min((blueprint.database?.indexingNotes.length ?? 0) * 3, 9),
  );

  const security = clamp(
    blueprint.architecture?.authentication
      ? /rbac|oauth|jwt|session/i.test(blueprint.architecture.authentication)
        ? 78
        : /minimal|none/i.test(blueprint.architecture.authentication)
          ? 42
          : 65
      : 35,
  );

  const infrastructure = clamp(
    45 +
      (/postgres|managed|s3|cdn|redis/i.test(
        [
          blueprint.architecture?.storage,
          blueprint.architecture?.notifications,
          ...(blueprint.architecture?.technicalStack ?? []),
        ].join(" "),
      )
        ? 20
        : 0) +
      (/sqlite|local/i.test(blueprint.architecture?.storage ?? "") ? -15 : 8),
  );

  const funding = clamp(
    blueprint.pricing
      ? 50 +
        (blueprint.pricing.estimatedFixedPrice > 25000 ? 12 : 6) +
        (blueprint.pricing.assumptions.length > 2 ? 10 : 0) +
        (blueprint.business?.marketOpportunity ? 10 : 0)
      : 30,
  );

  const weeks =
    blueprint.roadmap?.phases.reduce((s, p) => s + p.durationWeeks, 0) ?? 12;
  const launch = clamp(90 - Math.max(weeks - 8, 0) * 3 - validation.failed * 3);

  const marketing = clamp(
    35 +
      Math.min((blueprint.business?.targetCustomers.length ?? 0) * 8, 24) +
      (blueprint.business?.businessModel ? 12 : 0) +
      (blueprint.business?.marketOpportunity ? 12 : 0),
  );

  const overall = clamp(
    business * 0.12 +
      technology * 0.12 +
      ux * 0.1 +
      architecture * 0.12 +
      database * 0.1 +
      security * 0.1 +
      infrastructure * 0.08 +
      funding * 0.1 +
      launch * 0.08 +
      marketing * 0.08,
  );

  return {
    business,
    technology,
    ux,
    architecture,
    database,
    security,
    infrastructure,
    funding,
    launch,
    marketing,
    overall,
  };
}
