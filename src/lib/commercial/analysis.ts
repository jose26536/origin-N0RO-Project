import type { BlueprintPayload } from "@/lib/brain/types";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { CommercialAnalysis, RiskBand } from "./types";

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function detectRisk(
  complexity: number,
  integrations: number,
  risks: number,
): RiskBand {
  if (complexity >= 0.75 || integrations >= 4 || risks >= 4) return "high";
  if (complexity >= 0.5 || integrations >= 2 || risks >= 2) return "medium";
  return "low";
}

/** Analyse blueprint + approved product for commercial intelligence. */
export function analyseCommercialContext(input: {
  blueprint: BlueprintPayload;
  app?: ProductAppSpec | null;
}): CommercialAnalysis {
  const { blueprint, app } = input;
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const integrations = blueprint.technical?.integrationNeeds ?? [];
  const pages = blueprint.product?.applicationPages ?? [];
  const screens = app?.routes.length ?? pages.length;
  const modules = app?.entities.length ?? Math.max(2, Math.ceil(features.length / 3));
  const customers = blueprint.business?.targetCustomers ?? [];
  const bizRisks = blueprint.business?.risks.length ?? 0;

  let complexity = 0.4;
  const assessment = blueprint.technical?.complexityAssessment?.toLowerCase() ?? "";
  if (assessment.includes("high")) complexity += 0.25;
  if (assessment.includes("moderate")) complexity += 0.1;
  if (features.length > 8) complexity += 0.1;
  if (integrations.length > 2) complexity += 0.08;
  if (app?.features.charts) complexity += 0.04;
  if ((blueprint.architecture?.technicalStack ?? []).some((s) => /ai|llm/i.test(s))) {
    complexity += 0.08;
  }
  complexity = clamp(complexity, 0.2, 1);

  const riskBand = detectRisk(complexity, integrations.length, bizRisks);
  const engineeringWeeks = clamp(
    Math.round(6 + features.length * 0.45 + modules * 0.8 + complexity * 4),
    6,
    24,
  );
  const qaWeeks = clamp(Math.round(engineeringWeeks * 0.28), 2, 8);
  const deploymentWeeks = clamp(Math.round(1 + complexity * 2), 1, 3);
  const teamSize = engineeringWeeks >= 14 ? 4 : engineeringWeeks >= 10 ? 3 : 2;
  const confidence = clamp(
    0.92 - (riskBand === "high" ? 0.12 : riskBand === "medium" ? 0.06 : 0.02),
    0.7,
    0.95,
  );

  const securityNotes = [
    blueprint.architecture?.authentication
      ? `Auth model: ${blueprint.architecture.authentication}`
      : "Authentication and session security required",
    "Role-based access for admin surfaces",
    riskBand === "high" ? "Security review before production cutover" : "Standard OWASP baseline",
  ];

  return {
    businessComplexity: Math.round(complexity * 100) / 100,
    featureCount: features.length || (app?.entities.length ?? 4) * 2,
    moduleCount: modules,
    screenCount: screens || 6,
    userTypes: customers.length ? customers : ["Primary user", "Admin"],
    integrations: integrations.length ? integrations : ["Email notifications"],
    securityNotes,
    performanceNotes: [
      "Core flows under 2s P95 on target infrastructure",
      app?.features.charts ? "Dashboard analytics cached / paginated" : "List views paginated",
    ],
    scalabilityNotes: [
      complexity >= 0.7
        ? "Horizontal scale path for peak concurrent users"
        : "Single-region deploy with headroom for early growth",
    ],
    infrastructureNotes: [
      "Managed hosting + CI/CD",
      "Staging + production environments",
      blueprint.architecture?.payments && !/no payment/i.test(blueprint.architecture.payments)
        ? "Payment provider sandbox → live"
        : "No payment rail in v1",
    ],
    maintenanceNotes: [
      "30-day warranty for defects in delivered scope",
      "Optional retainer for continuous improvement",
    ],
    riskBand,
    teamSize,
    engineeringWeeks,
    qaWeeks,
    deploymentWeeks,
    confidence,
    summary: `${blueprint.startupName} is a ${riskBand}-risk build with ${features.length || modules * 2} scoped capabilities across ${modules} modules and ~${screens || 6} screens. Estimated ${engineeringWeeks + qaWeeks + deploymentWeeks} calendar weeks with a team of ${teamSize}.`,
  };
}
