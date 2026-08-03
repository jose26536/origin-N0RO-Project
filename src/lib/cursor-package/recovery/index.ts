import type { CursorSprint, RecoveryState } from "../types";

/**
 * Recovery assumes no tasks complete at package generation time.
 * Cursor updates this during execution — package defines the schema.
 */
export function buildInitialRecovery(sprints: CursorSprint[]): RecoveryState {
  const current = sprints[0] ?? null;
  const allTasks = sprints.flatMap((s) => s.tasks);
  return {
    currentSprintId: current?.id ?? null,
    completedTaskIds: [],
    remainingTaskIds: allTasks.map((t) => t.id),
    lastFile: current?.files[0] ?? null,
    lastSprintId: current?.id ?? null,
    resumeInstructions: [
      "Open cursor-package/MASTER_PROMPT.md",
      "Read CURSOR_CONTEXT.md and AI_MEMORY.md",
      "Read PROJECT_RULES.md and ARCHITECTURE_RULES.md",
      current
        ? `Resume at ${current.id}: ${current.name}`
        : "No sprints available — regenerate Cursor Package",
      current?.files[0]
        ? `Last file hint: ${current.files[0]}`
        : "Continue from first remaining task",
      "Mark tasks done only after acceptance criteria pass",
      "Run npm install, lint, tests, and build before leaving the sprint",
      "Do not restart earlier sprints unless recovery lists them as remaining",
      "Use CHECKPOINTS.json to continue exactly where work stopped",
    ],
  };
}

export function formatRecoveryMarkdown(recovery: RecoveryState): string {
  return [
    "# Recovery / Resume Engine",
    "",
    "If Cursor crashes or stops mid-work, resume from this state. Do not restart from scratch.",
    "",
    `## Current Sprint`,
    "",
    recovery.currentSprintId ?? "(none)",
    "",
    "## Last sprint / file",
    "",
    `- lastSprintId: ${recovery.lastSprintId ?? "(none)"}`,
    `- lastFile: ${recovery.lastFile ?? "(none)"}`,
    "",
    "## Completed Tasks",
    "",
    recovery.completedTaskIds.length
      ? recovery.completedTaskIds.map((id) => `- ${id}`).join("\n")
      : "- (none yet)",
    "",
    "## Remaining Tasks",
    "",
    ...recovery.remainingTaskIds.map((id) => `- ${id}`),
    "",
    "## Resume Instructions",
    "",
    ...recovery.resumeInstructions.map((r) => `- ${r}`),
  ].join("\n");
}
