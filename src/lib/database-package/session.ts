import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportDatabasePackageArtifacts,
  generateDatabasePackage,
} from "./generate";
import type {
  DatabasePackageInputs,
  DatabasePackagePayload,
  DatabasePackageStatus,
} from "./types";

export function createDatabasePackageSession(input: {
  id: string;
  version: number;
  inputs: DatabasePackageInputs;
  previous?: DatabasePackagePayload | null;
}): DatabasePackagePayload {
  const now = new Date().toISOString();
  const generated = generateDatabasePackage(input.inputs);
  const failed =
    generated.uagErrors.length > 0 ||
    generated.package.validation.some((v) => v.severity === "error");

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
        action: input.previous ? "regenerated" : "created",
        note: `Database package v${input.version} — ${generated.package.entities.length} entities, readiness ${generated.package.readiness.overall}`,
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

export function applyDatabaseExport(
  session: DatabasePackagePayload,
  format: ExportFormat,
): DatabasePackagePayload {
  const pkg = exportDatabasePackageArtifacts(session, format);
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

export function transitionDatabasePackageStatus(
  session: DatabasePackagePayload,
  to: DatabasePackageStatus,
): DatabasePackagePayload {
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
