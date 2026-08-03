import type { CursorPackagePayload, CursorSprint } from "@/lib/cursor-package";
import type {
  FactoryCheckpoint,
  FactoryWorker,
  FactoryWorkerId,
  LiveSprintProgress,
  WorkspaceState,
} from "../types";

/**
 * Workspace runtime from real Cursor package + prior workspace state.
 * Progress is derived only from completedTaskIds — never invented percentages.
 */
export function buildWorkspaceRuntime(input: {
  cursorPackage: CursorPackagePayload;
  previous: { workspaceState: WorkspaceState; checkpoints: FactoryCheckpoint[] } | null;
  now: string;
}): {
  state: WorkspaceState;
  liveSprints: LiveSprintProgress[];
  checkpoints: FactoryCheckpoint[];
  workers: FactoryWorker[];
} {
  const sprints = [...input.cursorPackage.sprints].sort(
    (a, b) => a.order - b.order,
  );
  const completedTaskIds = [
    ...new Set([
      ...(input.previous?.workspaceState.completedTaskIds ?? []),
      ...completedFromRecovery(input.cursorPackage),
    ]),
  ];

  const resumeSprintId =
    input.previous?.workspaceState.currentSprintId ??
    input.cursorPackage.recovery.currentSprintId ??
    firstIncompleteSprintId(sprints, completedTaskIds) ??
    sprints[0]?.id ??
    null;

  const resumeIndex = Math.max(
    0,
    sprints.findIndex((s) => s.id === resumeSprintId),
  );
  const activeIndex = resumeIndex >= 0 ? resumeIndex : 0;

  const liveSprints: LiveSprintProgress[] = sprints.map((s, i) => {
    const taskIds = s.tasks.map((t) => t.id);
    const completed = taskIds.filter((id) => completedTaskIds.includes(id));
    const remaining = taskIds.filter((id) => !completedTaskIds.includes(id));
    const progressPercent =
      taskIds.length === 0
        ? 0
        : Math.round((completed.length / taskIds.length) * 100);

    let status: LiveSprintProgress["status"] = "pending";
    if (progressPercent >= 100 && taskIds.length > 0) {
      status = "done";
    } else if (i === activeIndex || (i < activeIndex && progressPercent < 100)) {
      // Prior incomplete sprints stay active until truly done
      status = i <= activeIndex ? "active" : "pending";
    }
    if (i < activeIndex && progressPercent >= 100) {
      status = "done";
    }
    if (i > activeIndex && progressPercent === 0) {
      status = "pending";
    }
    if (i > activeIndex && progressPercent > 0 && progressPercent < 100) {
      status = "active";
    }

    return {
      sprintId: s.id,
      sprintName: s.name,
      order: s.order,
      status,
      progressPercent: status === "done" ? 100 : progressPercent,
      objective: s.objective || s.focus,
      autoStarted: i === activeIndex,
      completedTaskIds: status === "done" ? taskIds : completed,
      remainingTaskIds: status === "done" ? [] : remaining,
      nextSprintId: s.nextSprintId,
    };
  });

  normalizeActiveSprint(liveSprints);

  const active =
    liveSprints.find((s) => s.status === "active") ??
    liveSprints.find((s) => s.status === "pending") ??
    null;
  const activeSprint =
    sprints.find((s) => s.id === active?.sprintId) ?? sprints[0] ?? null;

  const mergedCompleted = [
    ...new Set([
      ...completedTaskIds,
      ...liveSprints
        .filter((s) => s.status === "done")
        .flatMap((s) => s.completedTaskIds),
    ]),
  ];

  const currentTask =
    activeSprint?.tasks.find((t) => !mergedCompleted.includes(t.id)) ?? null;

  const activeFiles = activeSprint?.files.slice(0, 12) ?? [];
  const currentFile =
    input.previous?.workspaceState.currentFile &&
    activeFiles.includes(input.previous.workspaceState.currentFile)
      ? input.previous.workspaceState.currentFile
      : (currentTask?.plannedPaths[0] ?? activeFiles[0] ?? null);

  const workerId: FactoryWorkerId = "cursor";
  const checkpoints = buildCheckpoints({
    sprints,
    liveSprints,
    previous: input.previous?.checkpoints ?? [],
    currentFile,
    currentTaskId: currentTask?.id ?? null,
    workerId,
    now: input.now,
  });

  const blockedTaskIds = activeSprint
    ? activeSprint.dependsOn.length > 0
      ? activeSprint.tasks
          .filter((t) => !mergedCompleted.includes(t.id))
          .map((t) => t.id)
          .slice(0, 8)
      : []
    : [];

  const totalTasks = sprints.reduce((n, s) => n + s.tasks.length, 0);
  const estimatedCompletionPercent =
    totalTasks === 0
      ? 0
      : Math.round((mergedCompleted.length / totalTasks) * 100);

  const state: WorkspaceState = {
    currentSprintId: activeSprint?.id ?? null,
    currentSprintName: activeSprint?.name ?? null,
    currentFile,
    currentTaskId: currentTask?.id ?? null,
    currentTaskTitle: currentTask?.title ?? null,
    workerId,
    reviewStatus: "pending",
    checkpointId: checkpoints[checkpoints.length - 1]?.id ?? null,
    validationSummary:
      mergedCompleted.length === 0
        ? "Awaiting first completed task — validation armed"
        : `Completed ${mergedCompleted.length}/${totalTasks} tasks — lint · build · test · architecture`,
    estimatedCompletionPercent,
    completedTaskIds: mergedCompleted,
    blockedTaskIds,
    activeFiles,
  };

  const workers = buildWorkers(state, liveSprints, totalTasks);

  return { state, liveSprints, checkpoints, workers };
}

function completedFromRecovery(pkg: CursorPackagePayload): string[] {
  const recovery = pkg.recovery as {
    completedTaskIds?: string[];
    completedTasks?: string[];
  };
  return recovery.completedTaskIds ?? recovery.completedTasks ?? [];
}

function firstIncompleteSprintId(
  sprints: CursorSprint[],
  completedTaskIds: string[],
): string | null {
  for (const s of sprints) {
    const allDone =
      s.tasks.length > 0 &&
      s.tasks.every((t) => completedTaskIds.includes(t.id));
    if (!allDone) return s.id;
  }
  return sprints[sprints.length - 1]?.id ?? null;
}

/** Keep at most one active sprint; prefer earliest incomplete. */
function normalizeActiveSprint(live: LiveSprintProgress[]): void {
  const actives = live.filter((s) => s.status === "active");
  if (actives.length <= 1) {
    if (actives.length === 0) {
      const pending = live.find((s) => s.status === "pending");
      if (pending) {
        pending.status = "active";
        pending.autoStarted = true;
      }
    }
    return;
  }
  const keep = actives[0]!;
  for (const s of actives.slice(1)) {
    s.status = s.progressPercent > 0 ? "pending" : "pending";
    if (s.sprintId !== keep.sprintId && s.progressPercent >= 100) {
      s.status = "done";
    }
  }
}

function buildCheckpoints(input: {
  sprints: CursorSprint[];
  liveSprints: LiveSprintProgress[];
  previous: FactoryCheckpoint[];
  currentFile: string | null;
  currentTaskId: string | null;
  workerId: FactoryWorkerId;
  now: string;
}): FactoryCheckpoint[] {
  const out: FactoryCheckpoint[] = [...input.previous].slice(-40);
  for (const ls of input.liveSprints.filter((s) => s.status === "done")) {
    const exists = out.some(
      (c) => c.sprintId === ls.sprintId && c.label.includes("complete"),
    );
    if (!exists) {
      out.push({
        id: `cp_${ls.sprintId}_done`,
        sprintId: ls.sprintId,
        taskId: null,
        filePath: null,
        workerId: "cursor",
        label: `${ls.sprintId} complete — unlock next`,
        at: input.now,
      });
    }
  }
  const active = input.liveSprints.find((s) => s.status === "active");
  if (active) {
    const liveId = `cp_${active.sprintId}_live`;
    const existingIdx = out.findIndex((c) => c.id === liveId);
    const entry: FactoryCheckpoint = {
      id: liveId,
      sprintId: active.sprintId,
      taskId: input.currentTaskId,
      filePath: input.currentFile,
      workerId: input.workerId,
      label: `Live checkpoint — ${active.sprintName} (${active.progressPercent}%)`,
      at: input.now,
    };
    if (existingIdx >= 0) out[existingIdx] = entry;
    else out.push(entry);
  }
  return out.slice(-60);
}

function buildWorkers(
  state: WorkspaceState,
  live: LiveSprintProgress[],
  totalTasks: number,
): FactoryWorker[] {
  const activeId = state.currentSprintId;
  const doneTasks = state.completedTaskIds.length;
  const cursorUtil =
    totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

  return [
    {
      id: "cursor",
      name: "Cursor Session",
      status: state.currentTaskId ? "active" : "idle",
      currentSprintId: activeId,
      currentTaskId: state.currentTaskId,
      currentFile: state.currentFile,
      reviewStatus: "pending",
      utilizationPercent: cursorUtil,
    },
    {
      id: "claude",
      name: "Claude Session",
      status: state.currentTaskId ? "review" : "idle",
      currentSprintId: activeId,
      currentTaskId: state.currentTaskId,
      currentFile: state.currentFile,
      reviewStatus: "pending",
      // Claude utilization tracks review load = active task presence, not invented ratio
      utilizationPercent: state.currentTaskId ? Math.min(100, cursorUtil) : 0,
    },
    {
      id: "qa",
      name: "QA Session",
      status: live.some((s) => s.status === "done") ? "idle" : "idle",
      currentSprintId: activeId,
      currentTaskId: null,
      currentFile: null,
      reviewStatus: "n/a",
      utilizationPercent: live.filter((s) => s.status === "done").length > 0
        ? Math.round(
            (live.filter((s) => s.status === "done").length /
              Math.max(1, live.length)) *
              100,
          )
        : 0,
    },
    {
      id: "github",
      name: "GitHub Session",
      status: "idle",
      currentSprintId: null,
      currentTaskId: null,
      currentFile: null,
      reviewStatus: "n/a",
      utilizationPercent:
        live.every((s) => s.status === "done") && live.length > 0 ? 100 : 0,
    },
  ];
}
