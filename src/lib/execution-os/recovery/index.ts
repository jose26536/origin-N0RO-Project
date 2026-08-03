import type {
  ExecutionOsInputs,
  RecoveryCheckpoint,
} from "../types";

/** Recovery engine — resume last file / artifact / package / test without full restart. */
export function buildRecoveryEngine(input: ExecutionOsInputs): {
  checkpoints: RecoveryCheckpoint[];
  active: RecoveryCheckpoint | null;
  engineStatus: "idle" | "armed" | "resuming";
} {
  const checkpoints: RecoveryCheckpoint[] = [];
  const cursor = input.cursorPackage;
  const orch = input.orchestrator;
  const cc = input.controlCenter;

  if (cursor) {
    const sprint = cursor.sprints.find(
      (s) => s.id === cursor.recovery.currentSprintId,
    );
    const lastPath =
      cc?.snapshot.recovery.lastFile ??
      sprint?.tasks.find((t) => t.status === "pending")?.plannedPaths[0] ??
      sprint?.tasks[0]?.plannedPaths[0] ??
      null;
    const lastArtifact =
      cursor.artifacts[cursor.artifacts.length - 1]?.metadata.path ?? null;

    checkpoints.push({
      id: `cp-cursor-${cursor.id}`,
      workerId: "cursor",
      lastFile: lastPath,
      lastArtifact,
      lastPackage: "cursor",
      lastTest: cursor.verification.verificationChecklist[0] ?? null,
      lastSprintId: cursor.recovery.currentSprintId,
      lastSprintName: sprint?.name ?? cc?.snapshot.recovery.lastSprintName ?? null,
      remainingTaskIds: cursor.recovery.remainingTaskIds,
      resumeInstructions:
        cursor.recovery.resumeInstructions.length > 0
          ? cursor.recovery.resumeInstructions
          : [
              "Resume from last sprint checkpoint",
              "Do not regenerate completed packages",
              "Continue remaining tasks only",
            ],
      canResumeWithoutFullRestart: true,
    });
  }

  if (orch?.recoveryPoint.resumeFrom) {
    checkpoints.push({
      id: `cp-orch-${orch.id}`,
      workerId: "supervisor",
      lastFile: null,
      lastArtifact: orch.artifactBus[orch.artifactBus.length - 1]?.paths[0] ?? null,
      lastPackage: orch.recoveryPoint.lastSuccessfulPackageId,
      lastTest: null,
      lastSprintId: cursor?.recovery.currentSprintId ?? null,
      lastSprintName: null,
      remainingTaskIds: [],
      resumeInstructions: [
        `Resume package wave from ${orch.recoveryPoint.resumeFrom}`,
        "Skip verified artifact bus entries",
      ],
      canResumeWithoutFullRestart: true,
    });
  }

  if (orch?.failures.length) {
    for (const f of orch.failures.slice(0, 3)) {
      checkpoints.push({
        id: `cp-fail-${f.id}`,
        workerId:
          f.packageId === "claude"
            ? "claude"
            : f.packageId === "github"
              ? "github"
              : f.packageId === "qa"
                ? "qa"
                : "cursor",
        lastFile: null,
        lastArtifact: null,
        lastPackage: f.packageId,
        lastTest: null,
        lastSprintId: cursor?.recovery.currentSprintId ?? null,
        lastSprintName: null,
        remainingTaskIds: [],
        resumeInstructions: [
          `Recover after failure: ${f.message}`,
          "Do not restart full pipeline",
        ],
        canResumeWithoutFullRestart: true,
      });
    }
  }

  const active =
    checkpoints.find((c) => c.remainingTaskIds.length > 0) ??
    checkpoints.find((c) => c.workerId === "supervisor") ??
    checkpoints[0] ??
    null;

  const engineStatus =
    orch?.failures.length || (active && active.remainingTaskIds.length > 0)
      ? "resuming"
      : checkpoints.length
        ? "armed"
        : "idle";

  return { checkpoints, active, engineStatus };
}
