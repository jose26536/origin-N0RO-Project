import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportAiFactoryArtifacts,
  generateAiFactory,
} from "./generate";
import type {
  AiFactoryInputs,
  AiFactoryPayload,
  AiFactoryStatus,
} from "./types";

export function createAiFactorySession(input: {
  id: string;
  version: number;
  inputs: AiFactoryInputs;
  previous?: AiFactoryPayload | null;
}): AiFactoryPayload {
  const now = new Date().toISOString();
  const generated = generateAiFactory({
    ...input.inputs,
    previous: input.previous ?? input.inputs.previous ?? null,
  });
  const failed =
    generated.uagErrors.length > 0 || !generated.package.snapshot.gate.executable;

  return {
    ...generated.package,
    id: input.id,
    version: input.version,
    status: failed ? "failed" : "running",
    exports: [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "resumed" : "launched",
        note: `AI Factory v${input.version} — sprint ${generated.package.snapshot.workspaceState.currentSprintId ?? "n/a"} · executable=${generated.package.snapshot.gate.executable}`,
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

export function applyAiFactoryExport(
  session: AiFactoryPayload,
  format: ExportFormat,
): AiFactoryPayload {
  const pkg = exportAiFactoryArtifacts(session, format);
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

export function transitionAiFactoryStatus(
  session: AiFactoryPayload,
  to: AiFactoryStatus,
): AiFactoryPayload {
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
