import type {
  FactoryWorker,
  LiveSprintProgress,
  LiveValidationCheck,
  ProductivityAnalytics,
  WorkspaceState,
} from "../types";

/** Analytics from measured sprint/task/validation state only — no invented attributions. */
export function buildAnalytics(input: {
  liveSprints: LiveSprintProgress[];
  workers: FactoryWorker[];
  validation: LiveValidationCheck[];
  state: WorkspaceState;
}): ProductivityAnalytics {
  const done = input.liveSprints.filter((s) => s.status === "done").length;
  const total = Math.max(1, input.liveSprints.length);
  const pass = input.validation.filter((v) => v.result === "PASS").length;
  const fail = input.validation.filter((v) => v.result === "FAIL").length;
  const checks = pass + fail;
  const qualityScore =
    checks === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round((pass / checks) * 100)));

  const tasksDone = input.state.completedTaskIds.length;

  return {
    aiVelocityTasksPerSprint: Number((tasksDone / total).toFixed(2)),
    sprintVelocityPercent: Math.round((done / total) * 100),
    averageFixes: fail,
    retries: fail,
    qualityScore,
    aiUtilizationPercent: Math.round(
      input.workers.reduce((a, w) => a + w.utilizationPercent, 0) /
        Math.max(1, input.workers.length),
    ),
    workerEfficiency: input.workers.map((w) => ({
      workerId: w.id,
      efficiencyPercent: w.utilizationPercent,
      // Only Cursor owns completed implementation tasks in this runtime model
      tasksHandled: w.id === "cursor" ? tasksDone : 0,
    })),
  };
}
