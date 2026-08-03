import type {
  BuildAgentInputs,
  ModuleProgressStatus,
  WorkerAssignment,
} from "../types";
import { discoverModules } from "../module-builder";
import { routeWorkers } from "../worker-router";
import { buildDependencyGraph } from "../dependency-engine";
import { planIncrementalBuild } from "../incremental";
import { mergeWorkerOutputs } from "../merge-engine";
import { runCompileMonitor } from "../compile-monitor";
import { createCheckpoints, smartRollback } from "../checkpoint";
import { buildProgress } from "../progress";
import { computeBuildMetrics } from "../metrics";
import { buildAgentTimeline } from "../timeline";

/** Execute approved architecture only — no engineering decisions. */
export function executeBuild(input: BuildAgentInputs) {
  const discovery = discoverModules(input);
  const graph = buildDependencyGraph(discovery.modules);
  const incremental = planIncrementalBuild({
    modules: discovery.modules,
    edges: graph.edges,
    previous: input.previous,
    changedModuleIds: input.changedModuleIds,
  });

  let assignments = routeWorkers(discovery.modules);
  const rebuild = new Set(incremental.rebuildModuleIds);
  assignments = assignments.map((a) =>
    advanceAssignment(a, rebuild.has(a.moduleId), incremental.skippedModuleIds.includes(a.moduleId)),
  );

  const merge = mergeWorkerOutputs({
    assignments,
    rebuildModuleIds: incremental.rebuildModuleIds,
    modules: discovery.modules,
  });

  const compile = runCompileMonitor({
    merge,
    incremental,
    planPhaseCount: input.buildPlan.phases.length,
  });

  const checkpoints = createCheckpoints({
    modules: discovery.modules,
    assignments,
    rebuildModuleIds: incremental.rebuildModuleIds,
    compile,
  });

  const previousGreen =
    input.previous?.snapshot.checkpoints.filter((c) => c.validation === "green") ??
    [];
  const rollbacks = smartRollback({
    compile,
    checkpoints,
    previousGreen,
  });

  const compilePassed =
    compile.typescript === "PASS" && compile.build === "PASS";
  const progress = buildProgress({
    modules: discovery.modules,
    assignments,
    incremental,
    compilePassed,
  });

  const metrics = computeBuildMetrics({
    assignments,
    incremental,
    merge,
    compile,
    rollbacks,
    moduleCount: discovery.modules.length,
  });

  const sandboxPassed =
    input.sandbox?.snapshot.gate.overall === "PASS"
      ? true
      : input.sandbox
        ? false
        : null;

  const timeline = buildAgentTimeline({
    incremental,
    merge,
    compile,
    rollbacks,
    sandboxPassed,
  });

  const executions = assignments
    .filter((a) => rebuild.has(a.moduleId))
    .map((a) => ({
      id: crypto.randomUUID(),
      moduleId: a.moduleId,
      workerId: a.workerId,
      status: a.status,
      startedAt: a.assignedAt,
      finishedAt: a.completedAt,
    }));

  const githubReady =
    compilePassed &&
    rollbacks.length === 0 &&
    sandboxPassed !== false;

  const auditTrail = [
    ...assignments.map((a) => ({
      id: a.id,
      at: a.assignedAt,
      actor: a.workerName,
      action: "assign",
      detail: a.auditableNote,
    })),
    ...merge.conflicts.map((c) => ({
      id: c.id,
      at: new Date().toISOString(),
      actor: "merge",
      action: "conflict",
      detail: c.detail,
    })),
    {
      id: crypto.randomUUID(),
      at: compile.at,
      actor: "compile",
      action: "monitor",
      detail: `tsc=${compile.typescript} build=${compile.build} tests=${compile.tests}`,
    },
    ...rollbacks.map((r) => ({
      id: r.id,
      at: r.at,
      actor: "rollback",
      action: "restore",
      detail: r.detail,
    })),
  ];

  return {
    discovery: {
      modules: discovery.modules,
      inventedForbidden: true as const,
      sourcePackages: discovery.sourcePackages,
    },
    assignments,
    dependencyGraph: graph,
    incremental,
    executions,
    merge,
    compile: [compile],
    checkpoints,
    rollbacks,
    progress,
    metrics,
    timeline,
    gate: {
      githubReady,
      sandboxRequired: true,
      reason: githubReady
        ? "Compile green — GitHub handoff ready"
        : "Build Agent gate closed until compile/sandbox conditions met",
    },
    auditTrail,
    constraints: {
      noArchitectureDecisions: true as const,
      noTechnologyDecisions: true as const,
      noSpecMutation: true as const,
      executeOnly: true as const,
    },
  };
}

function advanceAssignment(
  a: WorkerAssignment,
  rebuild: boolean,
  skipped: boolean,
): WorkerAssignment {
  let status: ModuleProgressStatus = "pending";
  let completedAt: string | null = null;
  if (skipped) {
    status = "completed";
    completedAt = new Date().toISOString();
  } else if (rebuild) {
    status = "building";
    completedAt = null;
  }
  return { ...a, status, completedAt, version: a.version };
}
