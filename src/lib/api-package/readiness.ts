import type {
  ApiArchitecturePackage,
  ApiOperationSpec,
  ApiResourceSpec,
  ReadinessDimension,
} from "./types";

export function computeApiReadiness(input: {
  resources: ApiResourceSpec[];
  operations: ApiOperationSpec[];
  cycles: string[][];
  architecture: ApiArchitecturePackage;
  validationErrorCount: number;
}): { overall: number; dimensions: ReadinessDimension[] } {
  const n = input.resources.length || 1;
  const avgOps = input.operations.length / n;
  const secured =
    input.architecture.security.scopes.length > 0 &&
    input.architecture.security.permissions.length > 0;
  const versioned = Boolean(input.architecture.versioning.policy);

  const dimensions: ReadinessDimension[] = [
    {
      id: "consistency",
      label: "Consistency",
      score: clamp(
        100 - input.cycles.length * 18 - input.validationErrorCount * 8,
      ),
      explanation:
        "Penalizes circular integrations and validation errors against discovered resources.",
    },
    {
      id: "api_simplicity",
      label: "API Simplicity",
      score: clamp(100 - Math.max(0, avgOps - 5) * 8 - n * 1.5),
      explanation: `Average ${avgOps.toFixed(1)} operations per resource; fewer is simpler.`,
    },
    {
      id: "extensibility",
      label: "Extensibility",
      score: clamp(
        55 +
          (versioned ? 20 : 0) +
          input.architecture.pagination.alternatives.length * 5,
      ),
      explanation:
        "Versioning policy and pagination alternatives support evolution.",
    },
    {
      id: "security",
      label: "Security",
      score: clamp(
        (secured ? 70 : 30) +
          Math.min(20, input.architecture.security.apiProtection.length * 4),
      ),
      explanation:
        "Scopes, permissions, and API protection controls drive security readiness.",
    },
    {
      id: "performance",
      label: "Performance",
      score: clamp(
        60 +
          (input.architecture.pagination.primary === "cursor" ||
          input.architecture.pagination.primary === "keyset"
            ? 20
            : 8) -
          input.cycles.length * 5,
      ),
      explanation:
        "Pagination strategy and absence of circular integrations support performance posture.",
    },
    {
      id: "maintainability",
      label: "Maintainability",
      score: clamp(100 - avgOps * 4 - input.validationErrorCount * 5),
      explanation:
        "Lower operation fan-out and fewer validation errors improve maintainability.",
    },
    {
      id: "confidence",
      label: "Confidence",
      score: clamp(
        40 +
          Math.min(25, n * 2) +
          (secured ? 15 : 0) +
          (versioned ? 10 : 0) -
          input.validationErrorCount * 5,
      ),
      explanation:
        "Resource coverage, security surface, and versioning increase confidence.",
    },
  ];

  const overall = Math.round(
    dimensions
      .filter((d) =>
        ["consistency", "security", "maintainability", "confidence"].includes(
          d.id,
        ),
      )
      .reduce((s, d) => s + d.score, 0) / 4,
  );

  return { overall, dimensions };
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
