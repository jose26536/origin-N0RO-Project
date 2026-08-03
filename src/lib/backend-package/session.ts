import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportBackendPackageArtifacts,
  generateBackendPackage,
} from "./generate";
import type {
  BackendPackageInputs,
  BackendPackagePayload,
  BackendPackageStatus,
} from "./types";

export function createBackendPackageSession(input: {
  id: string;
  version: number;
  inputs: BackendPackageInputs;
  previous?: BackendPackagePayload | null;
}): BackendPackagePayload {
  const now = new Date().toISOString();
  const generated = generateBackendPackage(input.inputs);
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
        note: `Backend package v${input.version} — ${generated.package.modules.length} modules, readiness ${generated.package.readiness.overall}`,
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

export function applyBackendExport(
  session: BackendPackagePayload,
  format: ExportFormat,
): BackendPackagePayload {
  const pkg = exportBackendPackageArtifacts(session, format);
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

export function transitionBackendPackageStatus(
  session: BackendPackagePayload,
  to: BackendPackageStatus,
): BackendPackagePayload {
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
