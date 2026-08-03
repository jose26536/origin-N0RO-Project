import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ApiResourceSpec, ApiRoadmapItem } from "./types";

export function buildApiRoadmap(input: {
  resources: ApiResourceSpec[];
  buildPlan: BuildPlanPayload;
}): ApiRoadmapItem[] {
  const phase =
    input.buildPlan.phases.find(
      (p) =>
        p.id === "PH-003" ||
        p.name.toLowerCase().includes("api") ||
        (p.packages ?? []).some((pkg) =>
          String(pkg).toLowerCase().includes("api"),
        ),
    ) ?? null;

  const contexts = [
    ...new Set(input.resources.map((r) => r.ownerContextName)),
  ];
  return contexts.map((ctx, i) => ({
    order: i + 1,
    title: `API architecture for ${ctx}`,
    phaseId: phase?.id ?? null,
    phaseName: phase?.name ?? null,
    focus: `Define resource contracts, operations, and security surface for ${ctx}`,
  }));
}
