import type {
  FactoryCheckpoint,
  FactoryWorkerId,
  RecoveryState,
  WorkspaceState,
} from "../types";

/** Resume exact file, sprint, checkpoint after crash. */
export function buildRecovery(input: {
  state: WorkspaceState;
  checkpoints: FactoryCheckpoint[];
}): RecoveryState {
  const last = input.checkpoints[input.checkpoints.length - 1] ?? null;
  return {
    resumable: true,
    lastSprintId: input.state.currentSprintId ?? last?.sprintId ?? null,
    lastTaskId: input.state.currentTaskId ?? last?.taskId ?? null,
    lastFile: input.state.currentFile ?? last?.filePath ?? null,
    lastCheckpointId: last?.id ?? input.state.checkpointId,
    lastWorkerId:
      (input.state.workerId as FactoryWorkerId | null) ?? last?.workerId ?? null,
    resumeInstructions: [
      "Open AI Factory Runtime recovery state",
      `Resume sprint: ${input.state.currentSprintId ?? last?.sprintId ?? "(none)"}`,
      `Resume task: ${input.state.currentTaskId ?? last?.taskId ?? "(none)"}`,
      `Resume file: ${input.state.currentFile ?? last?.filePath ?? "(none)"}`,
      `Resume worker: ${input.state.workerId ?? last?.workerId ?? "cursor"}`,
      "Do not restart finished sprints",
      "Continue only remaining tasks inside approved workspace paths",
      "Re-run live validation on the current file before proceeding",
    ],
  };
}
