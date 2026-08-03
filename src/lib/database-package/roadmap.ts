import type { BuildPlanPayload } from "@/lib/build-planner";
import type { DatabaseEntitySpec, DatabaseRoadmapItem } from "./types";

export function buildDatabaseRoadmap(input: {
  entities: DatabaseEntitySpec[];
  buildPlan: BuildPlanPayload;
}): DatabaseRoadmapItem[] {
  const phase =
    input.buildPlan.phases.find(
      (p) =>
        p.id === "PH-001" ||
        p.name.toLowerCase().includes("infrastructure") ||
        (p.packages ?? []).some((pkg) =>
          String(pkg).toLowerCase().includes("database"),
        ),
    ) ?? null;

  const contexts = [...new Set(input.entities.map((e) => e.ownerContextName))];
  return contexts.map((ctx, i) => ({
    order: i + 1,
    title: `Data architecture for ${ctx}`,
    phaseId: phase?.id ?? null,
    phaseName: phase?.name ?? null,
    focus: `Own entities in ${ctx}; define lifecycle, ownership, and read/write model boundaries`,
  }));
}
