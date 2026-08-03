import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { FileActivityEntry } from "../types";

export function buildFileActivity(input: {
  cursor: CursorPackagePayload | null;
  claude: ClaudePackagePayload | null;
}): FileActivityEntry[] {
  const entries: FileActivityEntry[] = [];
  if (!input.cursor) return entries;

  const completed = new Set(input.cursor.recovery.completedTaskIds);
  const current = input.cursor.recovery.currentSprintId;

  for (const sprint of input.cursor.sprints) {
    for (const task of sprint.tasks) {
      for (const path of task.plannedPaths) {
        const done = completed.has(task.id) || task.status === "done";
        let kind: FileActivityEntry["kind"] = "pending_review";
        if (done) kind = "approved";
        else if (sprint.id === current) kind = "created";
        else if (
          sprint.order <
          (input.cursor.sprints.find((s) => s.id === current)?.order ?? 0)
        )
          kind = "modified";

        entries.push({
          id: crypto.randomUUID(),
          path,
          kind,
          sprintId: sprint.id,
          workerId: "cursor",
          note: task.title,
        });
      }
    }
  }

  if (input.claude) {
    for (const a of input.claude.artifacts.slice(0, 12)) {
      entries.push({
        id: crypto.randomUUID(),
        path: a.metadata.path,
        kind: "pending_review",
        sprintId: null,
        workerId: "claude",
        note: "Claude review artifact",
      });
    }
  }

  return entries.slice(0, 120);
}
