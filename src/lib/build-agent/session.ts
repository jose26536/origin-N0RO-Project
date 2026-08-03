import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportBuildAgentArtifacts,
  generateBuildAgent,
} from "./generate";
import type {
  BuildAgentInputs,
  BuildAgentPayload,
  BuildAgentStatus,
} from "./types";

export function createBuildAgentSession(input: {
  id: string;
  version: number;
  inputs: BuildAgentInputs;
  previous?: BuildAgentPayload | null;
}): BuildAgentPayload {
  const now = new Date().toISOString();
  const generated = generateBuildAgent({
    ...input.inputs,
    previous: input.previous ?? input.inputs.previous,
  });
  const failed = generated.uagErrors.length > 0;

  return {
    ...generated.package,
    id: input.id,
    version: input.version,
    status: failed ? "failed" : "completed",
    exports: [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "refreshed" : "created",
        note: `Build Agent v${input.version} — ${generated.package.snapshot.discovery.modules.length} modules · rebuild ${generated.package.snapshot.incremental.rebuildModuleIds.length} · githubReady=${generated.package.snapshot.gate.githubReady}`,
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

export function applyBuildAgentExport(
  session: BuildAgentPayload,
  format: ExportFormat,
): BuildAgentPayload {
  const pkg = exportBuildAgentArtifacts(session, format);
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

export function transitionBuildAgentStatus(
  session: BuildAgentPayload,
  to: BuildAgentStatus,
): BuildAgentPayload {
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
