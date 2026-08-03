import type {
  FrontendArchitecturePackage,
  FrontendComponentSpec,
  FrontendScreenSpec,
  NavigationSpec,
  ReadinessDimension,
  UserFlowSpec,
} from "./types";

export function computeFrontendReadiness(input: {
  screens: FrontendScreenSpec[];
  components: FrontendComponentSpec[];
  navigation: NavigationSpec;
  flows: UserFlowSpec[];
  architecture: FrontendArchitecturePackage;
  validationErrorCount: number;
}): { overall: number; dimensions: ReadinessDimension[] } {
  const n = input.screens.length || 1;
  const layoutsUsed = new Set(input.screens.map((s) => s.layout)).size;
  const withPerms = input.screens.filter((s) => s.permissions.length > 0).length;
  const formCoverage =
    input.architecture.forms.formScreenIds.length /
    Math.max(1, input.screens.filter((s) => s.kind === "form" || s.kind === "auth").length || 1);

  const dimensions: ReadinessDimension[] = [
    {
      id: "ux_consistency",
      label: "UX Consistency",
      score: clamp(50 + layoutsUsed * 6 + Math.min(20, input.components.length)),
      explanation:
        "Layout variety and shared component coverage support consistent UX patterns.",
    },
    {
      id: "navigation_quality",
      label: "Navigation Quality",
      score: clamp(
        40 +
          Math.min(30, input.navigation.sidebar.length * 4) +
          Math.min(20, input.navigation.breadcrumbs.length) -
          input.validationErrorCount * 5,
      ),
      explanation:
        "Sidebar, breadcrumbs, and low navigation validation errors improve quality.",
    },
    {
      id: "accessibility_readiness",
      label: "Accessibility Readiness",
      score: clamp(
        55 +
          (input.architecture.forms.validationStrategy ? 15 : 0) +
          Math.min(15, input.flows.length * 3),
      ),
      explanation:
        "Form validation strategy and documented flows improve accessibility readiness (architecture-level).",
    },
    {
      id: "scalability",
      label: "Scalability",
      score: clamp(
        50 +
          input.architecture.stateManagement.cache.length * 5 +
          Math.min(20, n),
      ),
      explanation:
        "Cache strategy and screen modularity support UI scale.",
    },
    {
      id: "complexity",
      label: "Complexity",
      score: clamp(n * 3 + input.components.length * 2 + input.flows.length * 4),
      explanation: "Screen, component, and flow counts drive architectural complexity.",
    },
    {
      id: "maintainability",
      label: "Maintainability",
      score: clamp(100 - n * 1.5 - input.validationErrorCount * 6),
      explanation:
        "Fewer screens and validation errors improve maintainability.",
    },
    {
      id: "performance",
      label: "Performance",
      score: clamp(
        60 +
          input.architecture.stateManagement.optimisticUpdates.length * 2 +
          (input.architecture.stateManagement.offlineStrategy ? 10 : 0),
      ),
      explanation:
        "Optimistic updates and offline strategy indicate performance-aware architecture.",
    },
    {
      id: "confidence",
      label: "Confidence",
      score: clamp(
        35 +
          (withPerms / n) * 30 +
          formCoverage * 15 +
          Math.min(15, input.flows.length * 3) -
          input.validationErrorCount * 5,
      ),
      explanation:
        "Permission coverage, form architecture, and user flows increase confidence.",
    },
  ];

  const overall = Math.round(
    dimensions
      .filter((d) =>
        ["ux_consistency", "navigation_quality", "maintainability", "confidence"].includes(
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
