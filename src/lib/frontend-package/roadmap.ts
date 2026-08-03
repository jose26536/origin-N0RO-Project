import type { BuildPlanPayload } from "@/lib/build-planner";
import type { FrontendRoadmapItem, FrontendScreenSpec } from "./types";

export function buildFrontendRoadmap(input: {
  screens: FrontendScreenSpec[];
  buildPlan: BuildPlanPayload;
}): FrontendRoadmapItem[] {
  const phase =
    input.buildPlan.phases.find(
      (p) =>
        p.id === "PH-004" ||
        p.name.toLowerCase().includes("frontend") ||
        (p.packages ?? []).some((pkg) =>
          String(pkg).toLowerCase().includes("frontend"),
        ),
    ) ?? null;

  const kinds = [...new Set(input.screens.map((s) => s.kind))];
  return kinds.map((kind, i) => ({
    order: i + 1,
    title: `Frontend architecture for ${kind} screens`,
    phaseId: phase?.id ?? null,
    phaseName: phase?.name ?? null,
    focus: `Define layout, navigation, and component slots for ${kind} surfaces`,
  }));
}
