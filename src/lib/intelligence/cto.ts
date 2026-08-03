import type { BlueprintPayload } from "@/lib/brain/types";
import type { CtoRecommendation, ValidationReport } from "./types";

export function generateCtoRecommendations(
  blueprint: BlueprintPayload,
  validation: ValidationReport,
): CtoRecommendation[] {
  const recs: CtoRecommendation[] = [];
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const weeks =
    blueprint.roadmap?.phases.reduce((s, p) => s + p.durationWeeks, 0) ?? 12;
  const price = blueprint.pricing?.estimatedFixedPrice ?? 0;

  for (const issue of validation.issues.filter((i) => !i.passed)) {
    recs.push({
      id: `val-${issue.code}`,
      title: issue.title,
      category:
        issue.severity === "critical"
          ? "critical"
          : issue.severity === "high"
            ? "high"
            : issue.severity === "medium"
              ? "medium"
              : "low",
      reason: issue.description,
      impact: `Affects ${issue.sections.join(", ")} consistency and investor confidence.`,
      difficulty:
        issue.severity === "critical"
          ? "hard"
          : issue.severity === "high"
            ? "moderate"
            : "easy",
      priority: issue.severity,
      estimatedBenefit: issue.recommendation,
    });
  }

  if (features.filter((f) => f.priority === "P0").length > 6) {
    recs.push({
      id: "cto-scope",
      title: "Cut MVP to a sharper P0 set",
      category: "future",
      reason: "Too many must-ship features increases schedule slip probability.",
      impact: "Faster first launch and clearer product learning loops.",
      difficulty: "moderate",
      priority: "high",
      estimatedBenefit: "2–4 weeks recovered on critical path",
    });
  }

  if (weeks < 6 && price > 40000) {
    recs.push({
      id: "cto-timeline-budget",
      title: "Align budget with delivery calendar",
      category: "deployment",
      reason: "High investment against a short calendar implies parallel staffing or scope risk.",
      impact: "Reduces burn and missed-milestone risk.",
      difficulty: "hard",
      priority: "high",
      estimatedBenefit: "Credible delivery plan for stakeholders",
    });
  }

  if (!blueprint.architecture?.storage || /local|sqlite/i.test(blueprint.architecture.storage)) {
    recs.push({
      id: "cto-infra",
      title: "Plan managed database + backups early",
      category: "infrastructure",
      reason: "Local or lightweight storage is fine for prototypes, not production continuity.",
      impact: "Avoids data-loss and migration fire drills post-launch.",
      difficulty: "moderate",
      priority: "medium",
      estimatedBenefit: "Production-grade durability",
    });
  }

  if (
    blueprint.architecture?.authentication &&
    !/rbac|role|permission/i.test(blueprint.architecture.authentication) &&
    (blueprint.technical?.userRoles.length ?? 0) > 1
  ) {
    recs.push({
      id: "cto-security-rbac",
      title: "Implement RBAC for multi-role products",
      category: "security",
      reason: "Multiple roles without explicit permission model create privilege bugs.",
      impact: "Hardens tenancy and admin surfaces.",
      difficulty: "moderate",
      priority: "high",
      estimatedBenefit: "Lower security incident probability",
    });
  }

  const integrations = blueprint.technical?.integrationNeeds.length ?? 0;
  if (integrations >= 3) {
    recs.push({
      id: "cto-integrations",
      title: "Sequence integrations behind a stable core",
      category: "maintainability",
      reason: "Many third-party systems amplify coupling and QA cost.",
      impact: "Keeps the core product shippable while integrations land iteratively.",
      difficulty: "moderate",
      priority: "medium",
      estimatedBenefit: "Reduced integration thrash",
    });
  }

  if ((blueprint.api?.endpoints.length ?? 0) > 0) {
    recs.push({
      id: "cto-perf",
      title: "Define SLOs for critical API paths",
      category: "performance",
      reason: "Without latency/error budgets, performance debt accumulates unnoticed.",
      impact: "Protects UX under growth.",
      difficulty: "easy",
      priority: "low",
      estimatedBenefit: "Measurable reliability targets",
    });
  }

  recs.push({
    id: "cto-observability",
    title: "Ship logging, metrics, and error tracking with v1",
    category: "infrastructure",
    reason: "Production without observability turns every incident into guesswork.",
    impact: "Faster MTTR and safer releases.",
    difficulty: "easy",
    priority: "medium",
    estimatedBenefit: "Operational readiness",
  });

  recs.push({
    id: "cto-debt",
    title: "Reserve 15% capacity for tech debt each phase",
    category: "debt",
    reason: "Roadmaps that ignore debt compound velocity loss after month two.",
    impact: "Sustains delivery speed through later phases.",
    difficulty: "trivial",
    priority: "low",
    estimatedBenefit: "Longer-lived codebase health",
  });

  const order: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  return recs.sort(
    (a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9),
  );
}
