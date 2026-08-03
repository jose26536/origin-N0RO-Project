import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  exportControlCenterArtifacts,
  generateControlCenter,
} from "./generate";
import type {
  ControlCenterInputs,
  ControlCenterPayload,
  ControlCenterStatus,
} from "./types";

export function createControlCenterSession(input: {
  id: string;
  version: number;
  inputs: ControlCenterInputs;
  previous?: ControlCenterPayload | null;
}): ControlCenterPayload {
  const now = new Date().toISOString();
  const generated = generateControlCenter(input.inputs);
  const failed = generated.uagErrors.length > 0;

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
        action: input.previous ? "refreshed" : "created",
        note: `Control Center v${input.version} — overall ${generated.package.snapshot.readiness.overall}% · MVP ${generated.package.snapshot.mvp.remainingSprints} sprints left`,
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

export function applyControlCenterExport(
  session: ControlCenterPayload,
  format: ExportFormat,
): ControlCenterPayload {
  const pkg = exportControlCenterArtifacts(session, format);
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

export function transitionControlCenterStatus(
  session: ControlCenterPayload,
  to: ControlCenterStatus,
): ControlCenterPayload {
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
