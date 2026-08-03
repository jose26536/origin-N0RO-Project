import type { ExportFormat } from "@/lib/universal-artifact-generator";
import { exportApiPackageArtifacts, generateApiPackage } from "./generate";
import type {
  ApiPackageInputs,
  ApiPackagePayload,
  ApiPackageStatus,
} from "./types";

export function createApiPackageSession(input: {
  id: string;
  version: number;
  inputs: ApiPackageInputs;
  previous?: ApiPackagePayload | null;
}): ApiPackagePayload {
  const now = new Date().toISOString();
  const generated = generateApiPackage(input.inputs);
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
        note: `API package v${input.version} — ${generated.package.resources.length} resources, readiness ${generated.package.readiness.overall}`,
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

export function applyApiExport(
  session: ApiPackagePayload,
  format: ExportFormat,
): ApiPackagePayload {
  const pkg = exportApiPackageArtifacts(session, format);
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

export function transitionApiPackageStatus(
  session: ApiPackagePayload,
  to: ApiPackageStatus,
): ApiPackagePayload {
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
