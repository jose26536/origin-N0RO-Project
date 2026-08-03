import type {
  ExportFormat,
  ExportPackage,
  UniversalArtifact,
  ArtifactManifest,
} from "../types";
import { sha256 } from "../checksums";
import { manifestToJson } from "../manifest";
import { renderArtifactIndex } from "../renderer";

export function exportArtifacts(input: {
  format: ExportFormat;
  projectId: string;
  artifacts: UniversalArtifact[];
  manifest: ArtifactManifest | null;
}): ExportPackage {
  const createdAt = new Date().toISOString();
  switch (input.format) {
    case "json": {
      const body = JSON.stringify(
        {
          projectId: input.projectId,
          manifest: input.manifest,
          artifacts: input.artifacts,
        },
        null,
        2,
      );
      return packageOf("json", "artifacts.json", "application/json", body, input.artifacts.length, createdAt);
    }
    case "markdown": {
      const body = [
        `# Universal Artifacts — ${input.projectId}`,
        "",
        renderArtifactIndex(input.artifacts),
        "",
        input.manifest
          ? `## Manifest\n\n\`\`\`json\n${manifestToJson(input.manifest)}\`\`\``
          : "",
      ].join("\n");
      return packageOf(
        "markdown",
        "artifacts.md",
        "text/markdown",
        body,
        input.artifacts.length,
        createdAt,
      );
    }
    case "internal_package": {
      const body = JSON.stringify({
        kind: "n0ro.uag.internal_package",
        projectId: input.projectId,
        artifactIds: input.artifacts.map((a) => a.id),
        checksums: Object.fromEntries(
          input.artifacts.map((a) => [a.id, a.checksum]),
        ),
        manifest: input.manifest,
      });
      return packageOf(
        "internal_package",
        "uag-internal-package.json",
        "application/json",
        body,
        input.artifacts.length,
        createdAt,
      );
    }
    case "zip": {
      // Deterministic textual ZIP surrogate (no binary zip library).
      // Future generators still go through UAG — this is an export envelope.
      const entries = input.artifacts.map((a) => ({
        path: a.metadata.path,
        content: a.content ?? "",
        checksum: a.checksum,
      }));
      const body = [
        "UAG-ZIP-V1",
        `project=${input.projectId}`,
        `count=${entries.length}`,
        ...entries.map(
          (e) =>
            `FILE ${e.path}\nCHECKSUM ${e.checksum}\n---\n${e.content}\n===\n`,
        ),
      ].join("\n");
      return packageOf(
        "zip",
        "artifacts.uag.zip.txt",
        "application/x-uag-zip-surrogate",
        body,
        input.artifacts.length,
        createdAt,
      );
    }
    default: {
      const _exhaustive: never = input.format;
      throw new Error(`Unsupported export format: ${_exhaustive}`);
    }
  }
}

function packageOf(
  format: ExportFormat,
  filename: string,
  contentType: string,
  body: string,
  artifactCount: number,
  createdAt: string,
): ExportPackage {
  return {
    format,
    filename,
    contentType,
    body,
    artifactCount,
    checksum: sha256(body),
    createdAt,
  };
}
