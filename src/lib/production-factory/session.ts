import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportProductionFactoryArtifacts,
  generateProductionFactory,
} from "./generate";
import type {
  ProductionFactoryInputs,
  ProductionFactoryPayload,
  ProductionFactoryStatus,
} from "./types";

export function createProductionFactorySession(input: {
  id: string;
  version: number;
  inputs: ProductionFactoryInputs;
  previous?: ProductionFactoryPayload | null;
}): ProductionFactoryPayload {
  const now = new Date().toISOString();
  const generated = generateProductionFactory({
    ...input.inputs,
    previous: input.previous ?? input.inputs.previous ?? null,
  });
  const failed =
    generated.uagErrors.length > 0 || !generated.package.snapshot.gate.accepted;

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
        note: `Production Factory v${input.version} — readiness ${generated.package.snapshot.readiness.score} · artifacts ${generated.package.snapshot.stats.artifactCount}`,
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

export function applyProductionFactoryExport(
  session: ProductionFactoryPayload,
  format: ExportFormat,
): ProductionFactoryPayload {
  const pkg = exportProductionFactoryArtifacts(session, format);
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

export function transitionProductionFactoryStatus(
  session: ProductionFactoryPayload,
  to: ProductionFactoryStatus,
): ProductionFactoryPayload {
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
