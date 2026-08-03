import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportKnowledgeGraphArtifacts,
  generateKnowledgeGraph,
} from "./generate";
import type {
  GlobalMemoryStore,
  KnowledgeGraphInputs,
  KnowledgeGraphPayload,
  KnowledgeGraphStatus,
} from "./types";

export function createKnowledgeGraphSession(input: {
  id: string;
  version: number;
  inputs: KnowledgeGraphInputs;
  previous?: KnowledgeGraphPayload | null;
}): { session: KnowledgeGraphPayload; nextMemory: GlobalMemoryStore } {
  const now = new Date().toISOString();
  const generated = generateKnowledgeGraph(input.inputs);
  const failed = generated.uagErrors.length > 0;

  const session: KnowledgeGraphPayload = {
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
        note: `Knowledge Graph v${input.version} — ${generated.package.snapshot.stats.nodeCount} nodes / ${generated.package.snapshot.stats.patternCount} patterns`,
        createdAt: now,
      },
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };

  return { session, nextMemory: generated.nextMemory };
}

export function applyKnowledgeGraphExport(
  session: KnowledgeGraphPayload,
  format: ExportFormat,
): KnowledgeGraphPayload {
  const pkg = exportKnowledgeGraphArtifacts(session, format);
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

export function transitionKnowledgeGraphStatus(
  session: KnowledgeGraphPayload,
  to: KnowledgeGraphStatus,
): KnowledgeGraphPayload {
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
