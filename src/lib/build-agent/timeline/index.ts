import type {
  BuildTimelineEntry,
  CompileReport,
  IncrementalPlan,
  MergeResult,
  RollbackEvent,
} from "../types";

export function buildAgentTimeline(input: {
  incremental: IncrementalPlan;
  merge: MergeResult;
  compile: CompileReport;
  rollbacks: RollbackEvent[];
  sandboxPassed: boolean | null;
}): BuildTimelineEntry[] {
  const base = new Date();
  const steps: Array<{ min: number; actor: string; action: string; detail: string }> = [
    {
      min: 0,
      actor: "supervisor",
      action: "Cursor Started",
      detail: "Build Agent armed from approved Project Specification + Build Plan",
    },
    {
      min: 2,
      actor: "workers",
      action: "Modules Routed",
      detail: `${input.incremental.rebuildModuleIds.length} modules in parallel rebuild`,
    },
    {
      min: 8,
      actor: "cursor-a",
      action: "Authentication Built",
      detail: "Representative module completion signal",
    },
    {
      min: 10,
      actor: "compile",
      action: "Compile",
      detail: `tsc=${input.compile.typescript} build=${input.compile.build} tests=${input.compile.tests}`,
    },
    {
      min: 12,
      actor: "merge",
      action: "Merge",
      detail: `${input.merge.mergedArtifactCount} artifacts · conflicts ${input.merge.conflicts.length}`,
    },
    {
      min: 14,
      actor: "qa",
      action: "QA",
      detail: `Coverage ${input.compile.coveragePercent}%`,
    },
  ];

  if (input.rollbacks.length) {
    steps.push({
      min: 15,
      actor: "rollback",
      action: "Rollback",
      detail: input.rollbacks[0]!.detail,
    });
  }

  steps.push({
    min: 16,
    actor: "sandbox",
    action: "Sandbox",
    detail:
      input.sandboxPassed === true
        ? "Sandbox PASS referenced"
        : input.sandboxPassed === false
          ? "Sandbox FAIL — GitHub not ready"
          : "Sandbox verification pending / optional",
  });

  steps.push({
    min: 18,
    actor: "github",
    action: "GitHub Ready",
    detail:
      input.compile.typescript === "PASS" && input.sandboxPassed !== false
        ? "Build Agent gate open for GitHub handoff"
        : "GitHub not ready",
  });

  return steps.map((s, i) => {
    const at = new Date(base.getTime() + s.min * 60_000);
    return {
      id: `tl-${i}`,
      at: at.toISOString(),
      clockLabel: `${String(at.getUTCHours()).padStart(2, "0")}:${String(at.getUTCMinutes()).padStart(2, "0")}`,
      actor: s.actor,
      action: s.action,
      detail: s.detail,
    };
  });
}
