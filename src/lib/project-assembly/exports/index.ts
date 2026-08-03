import {
  exportArtifacts,
  type ExportFormat,
} from "@/lib/universal-artifact-generator";
import type { ProjectAssemblyPayload } from "../types";

export function exportProjectAssemblyArtifacts(
  payload: ProjectAssemblyPayload,
  format: ExportFormat,
) {
  return exportArtifacts({
    format,
    projectId: payload.projectId,
    artifacts: payload.artifacts,
    manifest: {
      version: payload.version,
      generatedAt: new Date().toISOString(),
      projectId: payload.projectId,
      phase: "PH-DOC",
      generator: "documentation",
      artifacts: payload.artifacts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        path: a.metadata.path,
        version: a.version,
        checksum: a.checksum,
        generator: String(a.generator),
        phase: a.phase,
        dependencies: a.dependencies,
      })),
      dependencies: payload.specification.dependencies.edges.map((e) => ({
        from: e.from,
        to: e.to,
      })),
    },
  });
}
