import type { BuildPlanPayload } from "@/lib/build-planner";

export function buildAssemblyRoadmap(buildPlan: BuildPlanPayload): Array<{
  order: number;
  phaseId: string;
  phaseName: string;
  packages: string[];
}> {
  return [...buildPlan.phases]
    .sort((a, b) => a.order - b.order)
    .map((p) => ({
      order: p.order,
      phaseId: p.id,
      phaseName: p.name,
      packages: (p.packages ?? []).map(String),
    }));
}
