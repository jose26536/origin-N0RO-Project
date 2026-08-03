import type {
  BackendModuleSpec,
  ModuleDependencyEdge,
  ReadinessDimension,
  BackendArchitecturePackage,
} from "./types";

export function computeReadiness(input: {
  modules: BackendModuleSpec[];
  edges: ModuleDependencyEdge[];
  cycles: string[][];
  architecture: BackendArchitecturePackage;
  validationErrorCount: number;
}): { overall: number; dimensions: ReadinessDimension[] } {
  const moduleCount = input.modules.length || 1;
  const avgComplexity =
    input.modules.reduce((s, m) => s + m.complexity, 0) / moduleCount;
  const avgDeps =
    input.modules.reduce((s, m) => s + m.dependencies.length, 0) / moduleCount;

  const withRules = input.modules.filter((m) => m.businessRules.length > 0).length;
  const withCommands = input.modules.filter((m) => m.commands.length > 0).length;
  const withQueries = input.modules.filter((m) => m.queries.length > 0).length;
  const withEvents = input.modules.filter((m) => m.events.length > 0).length;
  const layersOk = input.architecture.layers.filter((l) => l.present).length;

  const dimensions: ReadinessDimension[] = [
    {
      id: "backend_readiness",
      label: "Backend Readiness",
      score: clamp(
        100 -
          input.validationErrorCount * 8 -
          input.cycles.length * 15 +
          Math.min(20, moduleCount * 2),
      ),
      explanation:
        "Based on validation errors, circular dependencies, and discovered module coverage from the Domain Model.",
    },
    {
      id: "maintainability",
      label: "Maintainability",
      score: clamp(100 - avgComplexity * 6 - avgDeps * 4),
      explanation:
        "Lower average module complexity and dependency fan-out improve maintainability.",
    },
    {
      id: "scalability",
      label: "Scalability",
      score: clamp(
        55 +
          input.modules.filter((m) => m.kind === "feature").length * 4 -
          input.cycles.length * 10,
      ),
      explanation:
        "Feature-module separation supports scale; cycles reduce scalability headroom.",
    },
    {
      id: "complexity",
      label: "Complexity",
      score: clamp(avgComplexity * 10),
      explanation: `Average module complexity is ${avgComplexity.toFixed(1)} (1–10 scale).`,
    },
    {
      id: "coupling",
      label: "Coupling",
      score: clamp(avgDeps * 18 + input.edges.length),
      explanation: `Average outbound dependencies per module: ${avgDeps.toFixed(2)}.`,
    },
    {
      id: "cohesion",
      label: "Cohesion",
      score: clamp(
        (withRules / moduleCount) * 40 +
          (withCommands / moduleCount) * 30 +
          (withQueries / moduleCount) * 30,
      ),
      explanation:
        "Share of modules that own rules, commands, and queries from the Domain Model.",
    },
    {
      id: "module_balance",
      label: "Module Balance",
      score: clamp(
        100 -
          stdDev(input.modules.map((m) => m.ownedEntities.length)) * 12,
      ),
      explanation:
        "Variance in owned-entity counts across modules; lower variance is better balanced.",
    },
    {
      id: "technical_debt_risk",
      label: "Technical Debt Risk",
      score: clamp(
        input.cycles.length * 25 +
          input.modules.filter((m) => m.risk === "high").length * 12 +
          avgComplexity * 4,
      ),
      explanation:
        "Driven by cycles, high-risk modules, and elevated complexity.",
    },
    {
      id: "confidence",
      label: "Confidence",
      score: clamp(
        40 +
          layersOk * 8 +
          (withEvents / moduleCount) * 20 -
          input.validationErrorCount * 5,
      ),
      explanation:
        "Layer completeness, event coverage, and absence of validation errors.",
    },
  ];

  const overall = Math.round(
    dimensions
      .filter((d) =>
        ["backend_readiness", "maintainability", "scalability", "confidence"].includes(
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

function stdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}
