import type {
  AssembledModule,
  AssemblyValidationIssue,
  ProjectAssemblyInputs,
  ReadinessDimension,
} from "../types";

export function computeAssemblyReadiness(input: {
  inputs: ProjectAssemblyInputs;
  modules: AssembledModule[];
  validation: AssemblyValidationIssue[];
}): { overall: number; dimensions: ReadinessDimension[] } {
  const errors = input.validation.filter((v) => v.severity === "error").length;
  const warnings = input.validation.filter((v) => v.severity === "warning").length;
  const n = input.modules.length || 1;
  const layers = new Set(input.modules.map((m) => m.layer)).size;

  const dimensions: ReadinessDimension[] = [
    {
      id: "architecture",
      label: "Architecture",
      score: clamp(50 + layers * 8 - errors * 8),
      explanation: `${layers}/5 package layers present in assembled modules`,
    },
    {
      id: "consistency",
      label: "Consistency",
      score: clamp(100 - errors * 12 - warnings * 3),
      explanation: "Penalizes validation errors and warnings across packages",
    },
    {
      id: "coverage",
      label: "Coverage",
      score: clamp(
        (input.inputs.backendPackage.modules.length > 0 ? 20 : 0) +
          (input.inputs.databasePackage.entities.length > 0 ? 20 : 0) +
          (input.inputs.apiPackage.resources.length > 0 ? 20 : 0) +
          (input.inputs.frontendPackage.screens.length > 0 ? 20 : 0) +
          (input.inputs.qaPackage.surfaces.length > 0 ? 20 : 0),
      ),
      explanation: "Presence of content in each architecture package",
    },
    {
      id: "completeness",
      label: "Completeness",
      score: clamp(Math.min(100, n * 2)),
      explanation: `Assembled ${n} modules from approved packages`,
    },
    {
      id: "maintainability",
      label: "Maintainability",
      score: clamp(100 - Math.max(0, n - 40) - errors * 5),
      explanation: "Module count and error burden affect maintainability",
    },
    {
      id: "scalability",
      label: "Scalability",
      score: clamp(55 + layers * 5 + Math.min(20, input.inputs.apiPackage.resources.length)),
      explanation: "Layer separation and API resource count support scale",
    },
    {
      id: "risk",
      label: "Risk",
      score: clamp(errors * 15 + warnings * 4),
      explanation: "Higher when validation errors/warnings accumulate",
    },
    {
      id: "confidence",
      label: "Confidence",
      score: clamp(40 + layers * 8 - errors * 10),
      explanation: "Layer completeness minus validation errors",
    },
  ];

  const overall = Math.round(
    dimensions
      .filter((d) =>
        ["architecture", "consistency", "coverage", "confidence"].includes(d.id),
      )
      .reduce((s, d) => s + d.score, 0) / 4,
  );

  return { overall, dimensions };
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
