import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendModuleSpec, BackendRoadmapItem } from "./types";

export function buildBackendRoadmap(input: {
  modules: BackendModuleSpec[];
  buildPlan: BuildPlanPayload;
}): BackendRoadmapItem[] {
  const backendPhase =
    input.buildPlan.phases.find(
      (p) =>
        p.id === "PH-002" ||
        p.name.toLowerCase().includes("backend") ||
        (p.packages ?? []).some((pkg) =>
          String(pkg).toLowerCase().includes("backend"),
        ),
    ) ?? null;

  return [...input.modules]
    .sort((a, b) => a.implementationOrder - b.implementationOrder)
    .map((mod, i) => ({
      order: i + 1,
      moduleId: mod.id,
      moduleName: mod.name,
      phaseId: backendPhase?.id ?? null,
      phaseName: backendPhase?.name ?? null,
      storyHint: `Implement architecture for ${mod.name} (${mod.kind}, complexity ${mod.complexity})`,
      risk: mod.risk,
    }));
}
