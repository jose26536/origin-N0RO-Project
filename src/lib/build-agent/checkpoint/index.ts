import type {
  BuildCheckpointRecord,
  BuildWorkerId,
  CompileReport,
  DiscoveredModule,
  RollbackEvent,
  WorkerAssignment,
} from "../types";

/** Checkpoint after every completed module — resumable. */
export function createCheckpoints(input: {
  modules: DiscoveredModule[];
  assignments: WorkerAssignment[];
  rebuildModuleIds: string[];
  compile: CompileReport;
}): BuildCheckpointRecord[] {
  const rebuild = new Set(input.rebuildModuleIds);
  const green = input.compile.typescript === "PASS" && input.compile.build === "PASS";
  const now = new Date().toISOString();

  return input.modules
    .filter((m) => rebuild.has(m.id))
    .map((m) => {
      const a = input.assignments.find((x) => x.moduleId === m.id);
      return {
        id: crypto.randomUUID(),
        moduleId: m.id,
        moduleName: m.name,
        workerId: (a?.workerId ?? "cursor-a") as BuildWorkerId,
        files: [
          `src/${m.layer}/${slug(m.name)}/index.ts`,
          `src/${m.layer}/${slug(m.name)}/types.ts`,
        ],
        artifactPaths: [`modules/${m.id}/artifact.json`],
        metrics: {
          files: 2,
          deps: m.dependencies.length,
        },
        validation: green ? ("green" as const) : ("red" as const),
        timestamp: now,
        resumable: true as const,
      };
    });
}

/** Smart rollback — restore previous green checkpoint only; never full project restart. */
export function smartRollback(input: {
  compile: CompileReport;
  checkpoints: BuildCheckpointRecord[];
  previousGreen: BuildCheckpointRecord[];
}): RollbackEvent[] {
  if (input.compile.typescript === "PASS" && input.compile.build === "PASS") {
    return [];
  }

  const events: RollbackEvent[] = [];
  const failed = input.checkpoints.filter((c) => c.validation === "red");
  for (const f of failed) {
    const prior =
      input.previousGreen.find((p) => p.moduleId === f.moduleId) ??
      input.previousGreen[input.previousGreen.length - 1];
    if (!prior) continue;
    events.push({
      id: crypto.randomUUID(),
      failedModuleId: f.moduleId,
      restoredCheckpointId: prior.id,
      detail: `Compile failed — restored green checkpoint for ${f.moduleName}; resume from checkpoint (no full restart)`,
      at: new Date().toISOString(),
    });
  }
  return events;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "module";
}
