import type {
  ArtifactManifest,
  UniversalArtifact,
  ValidationIssue,
} from "../types";
import { checksumArtifact, detectDuplicateChecksums } from "../checksums";
import { assertMetadataComplete } from "../metadata";
import { isValidArtifactPath } from "../file-engine";

export function validateArtifacts(input: {
  artifacts: UniversalArtifact[];
  manifest: ArtifactManifest | null;
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const allIds = new Set(input.artifacts.map((a) => a.id));
  const seen = new Set<string>();

  for (const art of input.artifacts) {
    if (seen.has(art.id)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "duplicate_artifact",
        message: `Duplicate artifact id ${art.id}`,
        artifactId: art.id,
      });
    }
    seen.add(art.id);

    if (!isValidArtifactPath(art.metadata.path)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_path",
        message: `Invalid path ${art.metadata.path}`,
        artifactId: art.id,
      });
    }

    for (const dep of art.dependencies) {
      if (!allIds.has(dep)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: "error",
          type: "missing_dependency",
          message: `Missing dependency ${dep} for ${art.id}`,
          artifactId: art.id,
        });
      }
    }

    const expected = checksumArtifact({
      id: art.id,
      name: art.name,
      type: art.type,
      path: art.metadata.path,
      content: art.content,
      version: art.version,
    });
    if (art.checksum !== expected) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "checksum_mismatch",
        message: `Checksum mismatch for ${art.id}`,
        artifactId: art.id,
      });
    }

    const metaIssues = assertMetadataComplete(art.metadata);
    for (const msg of metaIssues) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_metadata",
        message: `${art.id}: ${msg}`,
        artifactId: art.id,
      });
    }
  }

  const dupChecksumIds = detectDuplicateChecksums(input.artifacts);
  for (const id of dupChecksumIds) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "duplicate_artifact",
      message: `Duplicate content checksum for ${id}`,
      artifactId: id,
    });
  }

  if (input.manifest) {
    if (input.manifest.projectId.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_manifest",
        message: "Manifest missing projectId",
        artifactId: null,
      });
    }
    for (const entry of input.manifest.artifacts) {
      if (!input.artifacts.some((a) => a.id === entry.id)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: "error",
          type: "invalid_manifest",
          message: `Manifest references missing artifact ${entry.id}`,
          artifactId: entry.id,
        });
      }
    }
  }

  return issues;
}
