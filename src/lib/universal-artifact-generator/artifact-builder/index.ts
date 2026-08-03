import type {
  ArtifactCreationRequest,
  FolderNode,
  UniversalArtifact,
} from "../types";
import { createArtifactFromInstruction } from "../artifact-factory";
import { applyFolderInstruction, linkChildFolders } from "../folder-engine";
import { applyConflictPolicy, isValidArtifactPath } from "../file-engine";
import { buildManifest } from "../manifest";
import { buildDependencyMap } from "../dependency-map";
import { validateArtifacts } from "../validators";
import { appendHistory } from "../history";

export type ArtifactBuildResult = {
  artifacts: UniversalArtifact[];
  folders: FolderNode[];
  warnings: string[];
  errors: string[];
};

/**
 * Sole creation pathway for project artifacts.
 * Generators must call this instead of writing files directly.
 */
export function buildArtifacts(
  request: ArtifactCreationRequest,
  existing: UniversalArtifact[] = [],
  existingFolders: FolderNode[] = [],
): ArtifactBuildResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  let artifacts = [...existing];
  let folders = [...existingFolders];
  const byPath = new Map(
    artifacts
      .filter((a) => a.type !== "folder")
      .map((a) => [a.metadata.path, a] as const),
  );

  for (const instruction of request.instructions) {
    const startedAt = Date.now();
    if (!isValidArtifactPath(instruction.path)) {
      errors.push(`invalid path: ${instruction.path}`);
      continue;
    }

    if (instruction.type === "folder" || instruction.type === "tree") {
      const folderResult = applyFolderInstruction({
        folders,
        path: instruction.path,
        mode: instruction.folderMode ?? "merge",
      });
      folders = folderResult.folders;
      const { artifact, warnings: w } = createArtifactFromInstruction({
        instruction,
        startedAt,
        defaults: {
          sourceRequirementIds: request.sourceRequirementIds,
          sourceUseCaseIds: request.sourceUseCaseIds,
          sourceDomainEntityIds: request.sourceDomainEntityIds,
          engineeringDecisionIds: request.engineeringDecisionIds,
          buildPlanPhaseId: request.buildPlanPhaseId ?? null,
        },
      });
      warnings.push(...w);
      artifact.status =
        folderResult.action === "skipped"
          ? "skipped"
          : folderResult.action === "replaced"
            ? "replaced"
            : folderResult.action === "merged"
              ? "merged"
              : "created";
      artifacts = upsertById(artifacts, artifact);
      continue;
    }

    const { artifact, warnings: w } = createArtifactFromInstruction({
      instruction: {
        ...instruction,
        generator: instruction.generator || request.generator,
        phase: instruction.phase || request.phase,
      },
      startedAt,
      defaults: {
        sourceRequirementIds: request.sourceRequirementIds,
        sourceUseCaseIds: request.sourceUseCaseIds,
        sourceDomainEntityIds: request.sourceDomainEntityIds,
        engineeringDecisionIds: request.engineeringDecisionIds,
        buildPlanPhaseId: request.buildPlanPhaseId ?? null,
      },
    });
    warnings.push(...w);

    const conflict = applyConflictPolicy({
      existing: byPath.get(artifact.metadata.path),
      policy: instruction.conflictPolicy ?? "overwrite",
      incoming: artifact,
    });

    if (conflict.action === "failed" || !conflict.artifact) {
      errors.push(conflict.error ?? `conflict at ${artifact.metadata.path}`);
      continue;
    }

    if (conflict.action === "skipped") {
      conflict.artifact = {
        ...conflict.artifact,
        status: "skipped",
      };
    }

    artifacts = upsertById(artifacts, conflict.artifact);
    byPath.set(conflict.artifact.metadata.path, conflict.artifact);
  }

  folders = linkChildFolders(folders);
  return { artifacts, folders, warnings, errors };
}

export function finalizeArtifactBatch(input: {
  projectId: string;
  phase: string;
  generator: string;
  artifacts: UniversalArtifact[];
  folders: FolderNode[];
}) {
  const manifest = buildManifest({
    projectId: input.projectId,
    phase: input.phase,
    generator: input.generator,
    artifacts: input.artifacts,
  });
  const dependencyMap = buildDependencyMap(input.artifacts);
  const validation = validateArtifacts({
    artifacts: input.artifacts,
    manifest,
  });
  return { manifest, dependencyMap, validation };
}

function upsertById(
  list: UniversalArtifact[],
  artifact: UniversalArtifact,
): UniversalArtifact[] {
  const map = new Map(list.map((a) => [a.id, a]));
  const prev = map.get(artifact.id);
  if (prev) {
    map.set(artifact.id, {
      ...artifact,
      version: Math.max(prev.version + 1, artifact.version),
      history: appendHistory(prev.history, artifact.history),
      createdAt: prev.createdAt,
    });
  } else {
    map.set(artifact.id, artifact);
  }
  return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
}
