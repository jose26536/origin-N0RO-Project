import type {
  BuildMetrics,
  CompileReport,
  IncrementalPlan,
  MergeResult,
  RollbackEvent,
  WorkerAssignment,
} from "../types";

export function computeBuildMetrics(input: {
  assignments: WorkerAssignment[];
  incremental: IncrementalPlan;
  merge: MergeResult;
  compile: CompileReport;
  rollbacks: RollbackEvent[];
  moduleCount: number;
}): BuildMetrics {
  const completed = input.incremental.skippedModuleIds.length +
    (input.compile.typescript === "PASS"
      ? input.incremental.rebuildModuleIds.length
      : 0);
  const workerGroups = new Set(input.assignments.map((a) => a.parallelGroup)).size;
  const workerEfficiency = Math.min(
    100,
    Math.round(40 + workerGroups * 12 + (input.compile.coveragePercent / 5)),
  );

  return {
    compileTimeMs: input.compile.durationMs,
    buildTimeMs: input.compile.durationMs + input.incremental.rebuildModuleIds.length * 5,
    testsRun: Math.max(1, input.incremental.rebuildModuleIds.length * 2),
    coveragePercent: input.compile.coveragePercent,
    filesTouched: input.incremental.rebuildModuleIds.length * 2,
    modulesTotal: input.moduleCount,
    modulesCompleted: Math.min(input.moduleCount, completed),
    retries: input.merge.conflicts.filter((c) => c.status === "retrying").length,
    mergeConflicts: input.merge.conflicts.length,
    rollbackCount: input.rollbacks.length,
    workerEfficiency,
  };
}
