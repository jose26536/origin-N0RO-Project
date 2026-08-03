import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportFrontendPackageArtifacts,
  generateFrontendPackage,
} from "./generate";
import type {
  FrontendPackageInputs,
  FrontendPackagePayload,
  FrontendPackageStatus,
} from "./types";

export function createFrontendPackageSession(input: {
  id: string;
  version: number;
  inputs: FrontendPackageInputs;
  previous?: FrontendPackagePayload | null;
}): FrontendPackagePayload {
  const now = new Date().toISOString();
  const generated = generateFrontendPackage(input.inputs);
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
        note: `Frontend package v${input.version} — ${generated.package.screens.length} screens, readiness ${generated.package.readiness.overall}`,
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

export function applyFrontendExport(
  session: FrontendPackagePayload,
  format: ExportFormat,
): FrontendPackagePayload {
  const pkg = exportFrontendPackageArtifacts(session, format);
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

export function transitionFrontendPackageStatus(
  session: FrontendPackagePayload,
  to: FrontendPackageStatus,
): FrontendPackagePayload {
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
