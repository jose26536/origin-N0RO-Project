import type { BlueprintPayload } from "@/lib/brain/types";
import type { RiskItem, ValidationReport } from "./types";

export function assessRisks(
  blueprint: BlueprintPayload,
  validation: ValidationReport,
): RiskItem[] {
  const weeks =
    blueprint.roadmap?.phases.reduce((s, p) => s + p.durationWeeks, 0) ?? 12;
  const price = blueprint.pricing?.estimatedFixedPrice ?? 0;
  const complexity = (
    blueprint.technical?.complexityAssessment ?? ""
  ).toLowerCase();
  const integrations = blueprint.technical?.integrationNeeds.length ?? 0;
  const aiHints = [
    ...(blueprint.technical?.recommendedFeatures.map((f) => f.name) ?? []),
    blueprint.architecture?.technicalStack.join(" ") ?? "",
  ]
    .join(" ")
    .toLowerCase();
  const hasAi = /ai|llm|openai|gpt|ml|model/.test(aiHints);
  const sqlite = /sqlite/i.test(blueprint.architecture?.storage ?? "");
  const failedCritical = validation.issues.filter(
    (i) => !i.passed && i.severity === "critical",
  ).length;

  const risks: RiskItem[] = [
    {
      id: "risk-business",
      category: "business",
      title: "Market and model uncertainty",
      severity:
        (blueprint.business?.risks.length ?? 0) >= 3 ? "high" : "medium",
      probability: (blueprint.business?.risks.length ?? 0) >= 3 ? "likely" : "possible",
      impact: "Misaligned GTM delays revenue and increases burn.",
      mitigation:
        "Validate willingness-to-pay with 5–10 design partners before locking scope.",
    },
    {
      id: "risk-technical",
      category: "technical",
      title: "Delivery complexity",
      severity: /high|enterprise|complex/.test(complexity)
        ? "high"
        : "medium",
      probability: featuresHeavy(blueprint) ? "likely" : "possible",
      impact: "Scope creep and rework across architecture and product.",
      mitigation: "Freeze P0, spike unknowns in week one, defer P2.",
    },
    {
      id: "risk-budget",
      category: "budget",
      title: "Budget overrun",
      severity: price > 60000 || failedCritical > 0 ? "high" : "medium",
      probability: weeks < 8 && price > 35000 ? "likely" : "possible",
      impact: "Stakeholder trust and runway pressure.",
      mitigation: "Phase commercial milestones and keep a 15% contingency.",
    },
    {
      id: "risk-timeline",
      category: "timeline",
      title: "Schedule slip",
      severity: weeks <= 4 ? "critical" : weeks <= 8 ? "high" : "medium",
      probability: weeks <= 6 ? "likely" : "possible",
      impact: "Missed launch window and compressed QA.",
      mitigation: "Protect a buffer sprint; cut non-critical UX polish first.",
    },
    {
      id: "risk-architecture",
      category: "architecture",
      title: "Architecture mismatch",
      severity: failedCritical > 0 || sqlite ? "high" : "medium",
      probability: sqlite ? "likely" : "possible",
      impact: "Costly re-architecture mid-build.",
      mitigation: "Validate stack against scale and auth requirements now.",
    },
    {
      id: "risk-deployment",
      category: "deployment",
      title: "Release & rollout risk",
      severity: "medium",
      probability: "possible",
      impact: "Painful first deploy and rollback gaps.",
      mitigation: "CI/CD, staging environment, and smoke checks before go-live.",
    },
    {
      id: "risk-security",
      category: "security",
      title: "Security exposure",
      severity:
        !blueprint.architecture?.authentication ||
        /minimal|none/i.test(blueprint.architecture.authentication)
          ? "high"
          : "medium",
      probability: "possible",
      impact: "Account takeover, data leakage, compliance blockers.",
      mitigation: "Auth hardening, RBAC, secrets management, and dependency audits.",
    },
    {
      id: "risk-infra",
      category: "infrastructure",
      title: "Infrastructure fragility",
      severity: sqlite ? "high" : "medium",
      probability: "possible",
      impact: "Downtime and data durability issues under load.",
      mitigation: "Managed DB, backups, health checks, and capacity planning.",
    },
    {
      id: "risk-ai-cost",
      category: "ai_cost",
      title: "AI usage cost volatility",
      severity: hasAi ? "high" : "low",
      probability: hasAi ? "likely" : "unlikely",
      impact: "Unit economics erode as traffic grows.",
      mitigation: "Caching, rate limits, model tiering, and per-tenant budgets.",
    },
    {
      id: "risk-vendor",
      category: "vendor_lockin",
      title: "Vendor lock-in",
      severity: integrations >= 4 ? "high" : "medium",
      probability: integrations >= 3 ? "likely" : "possible",
      impact: "Migration cost and negotiating leverage loss.",
      mitigation: "Wrap vendors behind interfaces; prefer portable data export.",
    },
  ];

  return risks;
}

function featuresHeavy(blueprint: BlueprintPayload): boolean {
  return (blueprint.technical?.recommendedFeatures.length ?? 0) >= 10;
}
