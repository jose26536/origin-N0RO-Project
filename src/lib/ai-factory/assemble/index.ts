import { buildWorkspaceRuntime } from "../runtime";
import { buildAgentPipeline } from "../agents";
import { runLiveValidation } from "../validation";
import { buildRecovery } from "../recovery";
import { buildWorkspaceDiff } from "../diff";
import { buildCoaching } from "../coaching";
import { buildAnalytics } from "../analytics";
import type {
  AiFactoryInputs,
  AiFactorySnapshot,
  RuntimeTimelineEntry,
} from "../types";

/** Assemble executable AI Factory snapshot from Cursor Package workspace. */
export function assembleAiFactory(input: AiFactoryInputs): AiFactorySnapshot {
  const now = new Date().toISOString();
  const previousRuntime = input.previous
    ? {
        workspaceState: input.previous.snapshot.workspaceState,
        checkpoints: input.previous.snapshot.runtime.checkpoints,
      }
    : null;

  const { state, liveSprints, checkpoints, workers } = buildWorkspaceRuntime({
    cursorPackage: input.cursorPackage,
    previous: previousRuntime,
    now,
  });

  const pipeline = buildAgentPipeline({
    cursorPackage: input.cursorPackage,
    state,
    liveSprints,
    workers,
    now,
  });

  const liveValidation = runLiveValidation({
    cursorPackage: input.cursorPackage,
    state,
    now,
  });

  const recovery = buildRecovery({ state, checkpoints });
  const diff = buildWorkspaceDiff({
    cursorPackage: input.cursorPackage,
    state,
    previous: input.previous ?? null,
  });
  const coaching = buildCoaching({ inputs: input, state });
  const analytics = buildAnalytics({
    liveSprints,
    workers,
    validation: liveValidation,
    state,
  });

  const timeline = buildTimeline({
    now,
    state,
    liveSprints,
    liveValidation,
    coachingCount: coaching.length,
    resumed: Boolean(input.previous),
  });

  const failCount = liveValidation.filter((v) => v.result === "FAIL").length;
  const executable =
    input.cursorPackage.sprints.length > 0 &&
    Boolean(state.currentSprintId) &&
    failCount === 0;

  return {
    launched: true,
    continuous: true,
    noArchitectureChanges: true,
    workspaceOnly: true,
    runtime: {
      currentWorker: state.workerId,
      completedTasks: state.completedTaskIds,
      blockedTasks: state.blockedTaskIds,
      checkpoints,
      activeFiles: state.activeFiles,
    },
    workspaceState: state,
    liveSprints,
    workers,
    pipeline,
    liveValidation,
    recovery,
    diff,
    coaching,
    analytics,
    timeline,
    gate: {
      executable,
      autoProgression: true,
      liveValidation: liveValidation.length > 0,
      recoveryReady: recovery.resumable,
      reason: executable
        ? "AI Factory launched — continuous autonomous development armed"
        : failCount > 0
          ? "Live validation failures block continuous execution"
          : "Cursor Package has no runnable sprints",
    },
  };
}

function buildTimeline(input: {
  now: string;
  state: AiFactorySnapshot["workspaceState"];
  liveSprints: AiFactorySnapshot["liveSprints"];
  liveValidation: AiFactorySnapshot["liveValidation"];
  coachingCount: number;
  resumed: boolean;
}): RuntimeTimelineEntry[] {
  const entries: RuntimeTimelineEntry[] = [
    {
      id: "tl-launch",
      at: input.now,
      kind: input.resumed ? "recovery" : "launch",
      detail: input.resumed
        ? `Resumed at ${input.state.currentSprintId ?? "n/a"} / ${input.state.currentFile ?? "n/a"}`
        : "AI Factory Runtime launched from Cursor Package",
    },
  ];

  for (const s of input.liveSprints) {
    if (s.status === "done") {
      entries.push({
        id: `tl-done-${s.sprintId}`,
        at: input.now,
        kind: "sprint_done",
        detail: `${s.sprintId} done — auto start next`,
      });
    }
    if (s.status === "active") {
      entries.push({
        id: `tl-active-${s.sprintId}`,
        at: input.now,
        kind: s.autoStarted ? "auto_progress" : "sprint_start",
        detail: `${s.sprintId} active (${s.progressPercent}%) — ${s.objective}`,
      });
    }
  }

  const fail = input.liveValidation.filter((v) => v.result === "FAIL").length;
  const pass = input.liveValidation.filter((v) => v.result === "PASS").length;
  entries.push({
    id: "tl-val",
    at: input.now,
    kind: "validation",
    detail: `Live validation: ${pass} PASS · ${fail} FAIL`,
  });
  entries.push({
    id: "tl-coach",
    at: input.now,
    kind: "coaching",
    detail: `${input.coachingCount} Knowledge / runtime coaching hints active`,
  });
  entries.push({
    id: "tl-agent",
    at: input.now,
    kind: "agent",
    detail: "Pipeline Cursor → Claude → QA → GitHub inside one workspace",
  });

  return entries;
}
