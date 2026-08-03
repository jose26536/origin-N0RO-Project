import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { SprintMonitorEntry, SprintExecStatus } from "../types";

export function buildSprintMonitor(
  cursor: CursorPackagePayload | null,
): SprintMonitorEntry[] {
  if (!cursor) return [];

  const currentId = cursor.recovery.currentSprintId;
  const completedTasks = new Set(cursor.recovery.completedTaskIds);

  return cursor.sprints.map((sprint) => {
    const done = sprint.tasks.filter((t) => completedTasks.has(t.id) || t.status === "done")
      .length;
    const total = Math.max(1, sprint.tasks.length);
    const percent = Math.round((done / total) * 100);

    let status: SprintExecStatus = "pending";
    if (percent === 100) status = "completed";
    else if (sprint.id === currentId) status = "running";
    else if (
      sprint.dependsOn.some((dep) => {
        const depSprint = cursor.sprints.find((s) => s.id === dep);
        if (!depSprint) return true;
        const depDone = depSprint.tasks.filter(
          (t) => completedTasks.has(t.id) || t.status === "done",
        ).length;
        return depDone < depSprint.tasks.length;
      })
    ) {
      status = "waiting";
    } else if (
      cursor.sprints.findIndex((s) => s.id === sprint.id) <
      cursor.sprints.findIndex((s) => s.id === currentId)
    ) {
      status = percent === 100 ? "completed" : "failed";
    }

    const blockedBy =
      status === "waiting"
        ? sprint.dependsOn.find((dep) => {
            const depSprint = cursor.sprints.find((s) => s.id === dep);
            if (!depSprint) return true;
            const depDone = depSprint.tasks.filter(
              (t) => completedTasks.has(t.id) || t.status === "done",
            ).length;
            return depDone < depSprint.tasks.length;
          }) ?? null
        : null;

    return {
      id: sprint.id,
      name: sprint.name,
      status: blockedBy ? "blocked" : status,
      percent,
      files: new Set(sprint.tasks.flatMap((t) => t.plannedPaths)).size,
      tests: `${sprint.validation.tests} · ${sprint.validation.build}`,
      dependencies: sprint.dependsOn,
      blockedBy,
      layer: sprint.layer,
    };
  });
}
