import type { ExportFormat } from "@/lib/universal-artifact-generator";
import { exportArtifacts } from "@/lib/universal-artifact-generator";
import { orchestratePackages } from "./executor";
import type {
  OrchestratorInputs,
  OrchestratorPayload,
  OrchestratorSessionStatus,
} from "./types";
import "./packages/register";

export function createOrchestratorSession(input: {
  id: string;
  version: number;
  inputs: OrchestratorInputs;
  previous?: OrchestratorPayload | null;
}): OrchestratorPayload {
  const now = new Date().toISOString();
  const result = orchestratePackages({
    ...input.inputs,
    previous: input.previous ?? null,
  });
  const failed =
    result.uagErrors.length > 0 ||
    result.payload.failures.length > 0 ||
    result.payload.graph.cycles.length > 0 ||
    result.payload.checkpoints.some(
      (c) => c.status === "failed" || c.status === "waiting",
    );

  return {
    ...result.payload,
    id: input.id,
    version: input.version,
    status: failed ? "failed" : "completed",
    exports: [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "rerun" : "created",
        note: `Orchestrator v${input.version} — progress ${result.payload.progressPercent}%`,
        createdAt: now,
      },
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

export function applyOrchestratorExport(
  session: OrchestratorPayload,
  format: ExportFormat,
): OrchestratorPayload {
  const pkg = exportArtifacts({
    format,
    projectId: session.projectId,
    artifacts: session.artifacts,
    manifest: {
      version: session.version,
      generatedAt: new Date().toISOString(),
      projectId: session.projectId,
      phase: "PH-ORCH",
      generator: "documentation",
      artifacts: session.artifacts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        path: a.metadata.path,
        version: a.version,
        checksum: a.checksum,
        generator: String(a.generator),
        phase: a.phase,
        dependencies: a.dependencies,
      })),
      dependencies: session.graph.edges.map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
  return {
    ...session,
    exports: [...session.exports.slice(-20), pkg],
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: "export",
        note: `Exported ${format} (${pkg.filename})`,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function transitionOrchestratorStatus(
  session: OrchestratorPayload,
  to: OrchestratorSessionStatus,
): OrchestratorPayload {
  const now = new Date().toISOString();
  return {
    ...session,
    status: to,
    approvedAt:
      to === "approved" || to === "completed" ? now : session.approvedAt,
    updatedAt: now,
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Status ${session.status} → ${to}`,
        createdAt: now,
      },
    ],
  };
}
