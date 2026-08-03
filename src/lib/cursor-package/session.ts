import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportCursorPackageArtifacts,
  generateCursorPackage,
} from "./generate";
import type {
  CursorPackageInputs,
  CursorPackagePayload,
  CursorPackageStatus,
} from "./types";

export function createCursorPackageSession(input: {
  id: string;
  version: number;
  inputs: CursorPackageInputs;
  previous?: CursorPackagePayload | null;
}): CursorPackagePayload {
  const now = new Date().toISOString();
  const generated = generateCursorPackage({
    ...input.inputs,
    previous: input.previous ?? input.inputs.previous ?? null,
  });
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
        note: `Cursor package v${input.version} — ${generated.package.sprints.length} sprints · ${generated.package.incremental.reason}`,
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

export function applyCursorExport(
  session: CursorPackagePayload,
  format: ExportFormat,
): CursorPackagePayload {
  const pkg = exportCursorPackageArtifacts(session, format);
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

export function transitionCursorPackageStatus(
  session: CursorPackagePayload,
  to: CursorPackageStatus,
): CursorPackagePayload {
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
