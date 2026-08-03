import type { ExportFormat } from "@/lib/universal-artifact-generator";
import { exportSandboxArtifacts, generateSandbox } from "./generate";
import type {
  SandboxInputs,
  SandboxPayload,
  SandboxStatus,
  TrustStore,
} from "./types";

export function createSandboxSession(input: {
  id: string;
  version: number;
  inputs: SandboxInputs;
  previous?: SandboxPayload | null;
}): { session: SandboxPayload; nextTrust: TrustStore } {
  const now = new Date().toISOString();
  const generated = generateSandbox(input.inputs);
  const failed =
    generated.uagErrors.length > 0 ||
    generated.package.snapshot.gate.overall === "FAIL";

  const session: SandboxPayload = {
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
        note: `Sandbox v${input.version} — ${generated.package.snapshot.gate.overall} · GitHub ${generated.package.snapshot.gate.githubUnlocked ? "unlocked" : "locked"}`,
        createdAt: now,
      },
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: generated.package.snapshot.gate.sprintApprovable ? now : null,
    supersedes: input.previous?.id ?? null,
  };

  return { session, nextTrust: generated.nextTrust };
}

export function applySandboxExport(
  session: SandboxPayload,
  format: ExportFormat,
): SandboxPayload {
  const pkg = exportSandboxArtifacts(session, format);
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

export function transitionSandboxStatus(
  session: SandboxPayload,
  to: SandboxStatus,
): SandboxPayload {
  if (to === "approved" && !session.snapshot.gate.sprintApprovable) {
    throw new Error("Cannot approve sprint without Sandbox PASS.");
  }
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
