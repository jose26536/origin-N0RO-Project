import type { ExportFormat } from "@/lib/universal-artifact-generator";
import { assembleProjectSpecification } from "./assembler";
import { exportProjectAssemblyArtifacts } from "./exports";
import type {
  ProjectAssemblyInputs,
  ProjectAssemblyPayload,
  ProjectAssemblyStatus,
} from "./types";

export function createProjectAssemblySession(input: {
  id: string;
  version: number;
  inputs: ProjectAssemblyInputs;
  previous?: ProjectAssemblyPayload | null;
}): ProjectAssemblyPayload {
  const now = new Date().toISOString();
  const assembled = assembleProjectSpecification(input.inputs);
  const failed =
    assembled.uagErrors.length > 0 ||
    assembled.specification.validation.some((v) => v.severity === "error");

  return {
    id: input.id,
    projectId: input.inputs.projectId,
    startupName: input.inputs.startupName,
    version: input.version,
    status: failed ? "failed" : "completed",
    uagSessionId: input.inputs.uagSessionId,
    uagSessionVersion: input.inputs.uagSessionVersion,
    packageVersions: {
      requirements: input.inputs.requirements.version,
      useCases: input.inputs.useCases.version,
      domainModel: input.inputs.domainModel.version,
      engineering: input.inputs.engineeringSession.version,
      buildPlan: input.inputs.buildPlan.version,
      backend: input.inputs.backendPackage.version,
      database: input.inputs.databasePackage.version,
      api: input.inputs.apiPackage.version,
      frontend: input.inputs.frontendPackage.version,
      qa: input.inputs.qaPackage.version,
    },
    specification: assembled.specification,
    artifacts: assembled.artifacts,
    exports: [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: `Project Specification v${input.version} — ${assembled.specification.modules.length} modules, readiness ${assembled.specification.readiness.overall}`,
        createdAt: now,
      },
      ...assembled.consistencyNotes.map((note) => ({
        id: crypto.randomUUID(),
        action: "consistency",
        note,
        createdAt: now,
      })),
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

export function applyProjectAssemblyExport(
  session: ProjectAssemblyPayload,
  format: ExportFormat,
): ProjectAssemblyPayload {
  const pkg = exportProjectAssemblyArtifacts(session, format);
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

export function transitionProjectAssemblyStatus(
  session: ProjectAssemblyPayload,
  to: ProjectAssemblyStatus,
): ProjectAssemblyPayload {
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
