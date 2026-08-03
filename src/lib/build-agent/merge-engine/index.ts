import type {
  BuildWorkerId,
  DiscoveredModule,
  MergeConflict,
  MergeResult,
  WorkerAssignment,
} from "../types";

/**
 * Merge parallel worker outputs.
 * Never merge conflicting artifacts silently — create merge tasks.
 */
export function mergeWorkerOutputs(input: {
  assignments: WorkerAssignment[];
  rebuildModuleIds: string[];
  modules: DiscoveredModule[];
}): MergeResult {
  const rebuild = new Set(input.rebuildModuleIds);
  const active = input.assignments.filter((a) => rebuild.has(a.moduleId));
  const byPath = new Map<string, WorkerAssignment[]>();

  for (const a of active) {
    const path = `modules/${a.moduleId}/artifact.json`;
    const list = byPath.get(path) ?? [];
    list.push(a);
    byPath.set(path, list);
  }

  // Simulate name-collision conflicts when same normalized name built by different workers in same group burst
  const conflicts: MergeConflict[] = [];
  const nameGroups = new Map<string, WorkerAssignment[]>();
  for (const a of active) {
    const key = a.moduleName.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const list = nameGroups.get(key) ?? [];
    list.push(a);
    nameGroups.set(key, list);
  }

  for (const [, group] of nameGroups) {
    const workers = new Set(group.map((g) => g.workerId));
    if (group.length > 1 && workers.size > 1 && sameLayerCollision(group, input.modules)) {
      const primary = group[0]!;
      conflicts.push({
        id: crypto.randomUUID(),
        moduleIds: group.map((g) => g.moduleId),
        artifactPaths: group.map((g) => `modules/${g.moduleId}/artifact.json`),
        assignedWorkerId: primary.workerId,
        status: "retrying",
        detail: `Parallel conflict on "${primary.moduleName}" — merge task assigned to ${primary.workerName}`,
      });
    }
  }

  return {
    mergedArtifactCount: active.length - conflicts.reduce((n, c) => n + c.moduleIds.length - 1, 0),
    conflicts,
    silentMergeForbidden: true,
  };
}

function sameLayerCollision(
  group: WorkerAssignment[],
  modules: DiscoveredModule[],
): boolean {
  const layers = new Set(
    group.map((g) => modules.find((m) => m.id === g.moduleId)?.layer),
  );
  return layers.size === 1;
}

export function resolveMergeWorker(conflict: MergeConflict): BuildWorkerId {
  return conflict.assignedWorkerId;
}
