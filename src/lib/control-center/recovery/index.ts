import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { RecoverySnapshot } from "../types";

export function buildRecoverySnapshot(
  cursor: CursorPackagePayload | null,
): RecoverySnapshot {
  if (!cursor) {
    return {
      lastSprintId: null,
      lastSprintName: null,
      lastFile: null,
      lastCommitHint: null,
      remainingTaskIds: [],
      nextAction: "Generate Cursor Package from Project Specification",
      resumeInstructions: [
        "Open Project Specification",
        "Generate Cursor Package",
        "Resume Control Center",
      ],
    };
  }

  const current = cursor.sprints.find(
    (s) => s.id === cursor.recovery.currentSprintId,
  );
  const lastFile =
    current?.tasks.flatMap((t) => t.plannedPaths)[0] ??
    cursor.sprints[0]?.tasks[0]?.plannedPaths[0] ??
    null;

  return {
    lastSprintId: current?.id ?? cursor.recovery.currentSprintId,
    lastSprintName: current?.name ?? null,
    lastFile,
    lastCommitHint: current
      ? `chore(${current.id}): resume ${current.tasks.find((t) => t.status === "pending")?.id ?? "tasks"}`
      : null,
    remainingTaskIds: cursor.recovery.remainingTaskIds,
    nextAction: current
      ? `Continue ${current.id}: ${current.tasks.find((t) => t.status === "pending")?.title ?? "remaining tasks"}`
      : "All Cursor tasks complete — advance to Claude/GitHub gates",
    resumeInstructions: cursor.recovery.resumeInstructions,
  };
}
