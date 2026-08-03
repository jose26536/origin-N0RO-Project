import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportImplementationFactoryArtifacts,
  generateImplementationFactory,
} from "./generate";
import type {
  ImplementationFactoryInputs,
  ImplementationFactoryPayload,
  ImplementationFactoryStatus,
} from "./types";

export function createImplementationFactorySession(input: {
  id: string;
  version: number;
  inputs: ImplementationFactoryInputs;
  previous?: ImplementationFactoryPayload | null;
}): ImplementationFactoryPayload {
  const now = new Date().toISOString();
  const generated = generateImplementationFactory({
    ...input.inputs,
    previous: input.previous ?? input.inputs.previous ?? null,
  });
  const failed =
    generated.uagErrors.length > 0 ||
    !generated.package.snapshot.gate.accepted;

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
        action: input.previous ? "regenerated" : "generated",
        note: `Implementation Factory v${input.version} — ${generated.package.snapshot.stats.fileCount} files · ${generated.package.snapshot.regeneration.reason}`,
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

export function applyImplementationFactoryExport(
  session: ImplementationFactoryPayload,
  format: ExportFormat,
): ImplementationFactoryPayload {
  const pkg = exportImplementationFactoryArtifacts(session, format);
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

export function transitionImplementationFactoryStatus(
  session: ImplementationFactoryPayload,
  to: ImplementationFactoryStatus,
): ImplementationFactoryPayload {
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
