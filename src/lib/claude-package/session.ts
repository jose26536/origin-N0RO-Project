import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportClaudePackageArtifacts,
  generateClaudePackage,
} from "./generate";
import type {
  ClaudePackageInputs,
  ClaudePackagePayload,
  ClaudePackageStatus,
} from "./types";

export function createClaudePackageSession(input: {
  id: string;
  version: number;
  inputs: ClaudePackageInputs;
  previous?: ClaudePackagePayload | null;
}): ClaudePackagePayload {
  const now = new Date().toISOString();
  const generated = generateClaudePackage(input.inputs);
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
        note: `Claude package v${input.version} — ${generated.package.reviews.length} reviews`,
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

export function applyClaudeExport(
  session: ClaudePackagePayload,
  format: ExportFormat,
): ClaudePackagePayload {
  const pkg = exportClaudePackageArtifacts(session, format);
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

export function transitionClaudePackageStatus(
  session: ClaudePackagePayload,
  to: ClaudePackageStatus,
): ClaudePackagePayload {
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
