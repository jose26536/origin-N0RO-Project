import type {
  DiscoveredModule,
  IncrementalPlan,
  ModuleProgress,
  ModuleProgressStatus,
  WorkerAssignment,
} from "../types";

export function buildProgress(input: {
  modules: DiscoveredModule[];
  assignments: WorkerAssignment[];
  incremental: IncrementalPlan;
  compilePassed: boolean;
}): {
  modules: ModuleProgress[];
  overallPercent: number;
} {
  const rebuild = new Set(input.incremental.rebuildModuleIds);
  const skipped = new Set(input.incremental.skippedModuleIds);

  const modules: ModuleProgress[] = input.modules.map((m) => {
    let status: ModuleProgressStatus = "pending";
    let percent = 0;
    if (skipped.has(m.id) && !rebuild.has(m.id)) {
      status = "completed";
      percent = 100;
    } else if (rebuild.has(m.id)) {
      if (input.compilePassed) {
        status = "completed";
        percent = 100;
      } else {
        status = "building";
        percent = 40;
      }
    }
    return {
      moduleId: m.id,
      name: m.name,
      status,
      bar: "█".repeat(Math.round(percent / 10)) + "░".repeat(10 - Math.round(percent / 10)),
      percent,
    };
  });

  const overallPercent =
    modules.length === 0
      ? 0
      : Math.round(
          modules.reduce((a, m) => a + m.percent, 0) / modules.length,
        );

  return { modules, overallPercent };
}
