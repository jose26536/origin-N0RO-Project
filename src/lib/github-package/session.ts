import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportGitHubPackageArtifacts,
  generateGitHubPackage,
} from "./generate";
import type {
  GitHubPackageInputs,
  GitHubPackagePayload,
  GitHubPackageStatus,
} from "./types";

export function createGitHubPackageSession(input: {
  id: string;
  version: number;
  inputs: GitHubPackageInputs;
  previous?: GitHubPackagePayload | null;
}): GitHubPackagePayload {
  const now = new Date().toISOString();
  const generated = generateGitHubPackage(input.inputs);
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
        note: `GitHub package v${input.version} — ${generated.package.milestones.length} milestones`,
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

export function applyGitHubExport(
  session: GitHubPackagePayload,
  format: ExportFormat,
): GitHubPackagePayload {
  const pkg = exportGitHubPackageArtifacts(session, format);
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

export function transitionGitHubPackageStatus(
  session: GitHubPackagePayload,
  to: GitHubPackageStatus,
): GitHubPackagePayload {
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
