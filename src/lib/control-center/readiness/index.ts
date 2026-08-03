import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { SprintMonitorEntry, LayerReadiness } from "../types";

/**
 * Layer readiness from real sprint monitor percents only.
 * When no sprint data exists for a layer, percent is 0 (UI shows incomplete — not invented).
 * Overall prefers measured sprint layers; otherwise uses Project Spec overall readiness.
 */
export function buildReadinessDashboard(input: {
  projectSpecification: ProjectAssemblyPayload;
  sprints: SprintMonitorEntry[];
}): { layers: LayerReadiness[]; overall: number } {
  const layers = ["backend", "frontend", "database", "api", "qa"] as const;

  const result: LayerReadiness[] = layers.map((layer) => {
    const related = input.sprints.filter((s) => s.layer === layer);
    const percent =
      related.length === 0
        ? 0
        : Math.round(
            related.reduce((s, x) => s + x.percent, 0) / related.length,
          );
    return {
      id: layer,
      label: layer[0]!.toUpperCase() + layer.slice(1),
      percent: Math.max(0, Math.min(100, percent)),
    };
  });

  const measured = layers.filter(
    (layer) => input.sprints.some((s) => s.layer === layer),
  );
  const overall =
    measured.length > 0
      ? Math.round(
          measured.reduce((sum, layer) => {
            const entry = result.find((l) => l.id === layer)!;
            return sum + entry.percent;
          }, 0) / measured.length,
        )
      : Math.round(
          input.projectSpecification.specification.readiness.overall ?? 0,
        );

  return { layers: result, overall };
}
