import type { ArtifactRecord } from "@/lib/product-generator";
import type {
  ArtifactCreationRequest,
  ExportFormat,
  UagSessionPayload,
  UniversalArtifact,
} from "./types";
import {
  buildArtifacts,
  finalizeArtifactBatch,
} from "./artifact-builder";
import { ensureManifestArtifact, buildManifest } from "./manifest";
import { exportArtifacts } from "./export";
import { historyEntry } from "./history";

export type CreateViaUagResult = {
  artifacts: UniversalArtifact[];
  folders: UagSessionPayload["folders"];
  manifest: NonNullable<UagSessionPayload["manifest"]>;
  dependencyMap: UagSessionPayload["dependencyMap"];
  validation: UagSessionPayload["validation"];
  warnings: string[];
  errors: string[];
};

/**
 * Public API — the only permitted way for generators to create artifacts.
 */
export function createArtifactsViaUag(
  request: ArtifactCreationRequest,
  existing?: {
    artifacts?: UniversalArtifact[];
    folders?: UagSessionPayload["folders"];
  },
): CreateViaUagResult {
  const built = buildArtifacts(
    request,
    existing?.artifacts ?? [],
    existing?.folders ?? [],
  );

  let artifacts = built.artifacts;
  const draftManifest = buildManifest({
    projectId: request.projectId,
    phase: request.phase,
    generator: request.generator,
    artifacts,
  });
  artifacts = ensureManifestArtifact(
    artifacts,
    draftManifest,
    request.generator,
  );

  const finalized = finalizeArtifactBatch({
    projectId: request.projectId,
    phase: request.phase,
    generator: request.generator,
    artifacts,
    folders: built.folders,
  });

  // Refresh manifest artifact to include itself consistently
  artifacts = ensureManifestArtifact(
    artifacts,
    finalized.manifest,
    request.generator,
  );
  const again = finalizeArtifactBatch({
    projectId: request.projectId,
    phase: request.phase,
    generator: request.generator,
    artifacts,
    folders: built.folders,
  });

  return {
    artifacts,
    folders: built.folders,
    manifest: again.manifest,
    dependencyMap: again.dependencyMap,
    validation: again.validation,
    warnings: built.warnings,
    errors: built.errors,
  };
}

/** Map UAG artifacts into Product Generator ArtifactRecord shape. */
export function toKernelArtifactRecords(
  artifacts: UniversalArtifact[],
): ArtifactRecord[] {
  return artifacts.map((a) => ({
    id: a.id,
    type:
      a.type === "manifest"
        ? "manifest"
        : a.type === "generator_output"
          ? "stub"
          : "package_meta",
    generatorId:
      a.generator === "uag" || a.generator === "kernel"
        ? "documentation"
        : a.generator,
    version: a.version,
    dependencies: a.dependencies,
    status:
      a.status === "failed"
        ? "failed"
        : a.status === "archived"
          ? "archived"
          : "ready",
    checksum: a.checksum,
    payloadRef: `uag://${a.metadata.path}`,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    history: a.history.map((h) => ({
      action: h.action,
      note: h.note,
      createdAt: h.createdAt,
    })),
  }));
}

export function createEmptyUagSession(input: {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  productGenerationSessionId: string | null;
  productGenerationVersion: number | null;
  previous?: UagSessionPayload | null;
}): UagSessionPayload {
  const now = new Date().toISOString();
  return {
    id: input.id,
    projectId: input.projectId,
    startupName: input.startupName,
    version: input.version,
    status: "draft",
    productGenerationSessionId: input.productGenerationSessionId,
    productGenerationVersion: input.productGenerationVersion,
    artifacts: input.previous?.artifacts ?? [],
    folders: input.previous?.folders ?? [],
    manifest: input.previous?.manifest ?? null,
    dependencyMap: input.previous?.dependencyMap ?? {
      nodes: [],
      edges: [],
      producedBy: {},
      dependsOn: {},
      dependedBy: {},
    },
    validation: [],
    exports: input.previous?.exports ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      historyEntry(
        input.previous ? "regenerated" : "created",
        `UAG session v${input.version}`,
      ),
    ],
    comments: input.previous?.comments ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

export function applyUagCreation(
  session: UagSessionPayload,
  request: ArtifactCreationRequest,
): UagSessionPayload {
  const result = createArtifactsViaUag(request, {
    artifacts: session.artifacts,
    folders: session.folders,
  });
  const now = new Date().toISOString();
  return {
    ...session,
    status: result.errors.length ? "failed" : "completed",
    artifacts: result.artifacts,
    folders: result.folders,
    manifest: result.manifest,
    dependencyMap: result.dependencyMap,
    validation: result.validation,
    history: [
      ...session.history,
      historyEntry(
        "create_artifacts",
        `Processed ${request.instructions.length} instructions (${result.errors.length} errors)`,
      ),
    ],
    updatedAt: now,
  };
}

export function applyExport(
  session: UagSessionPayload,
  format: ExportFormat,
): UagSessionPayload {
  const pkg = exportArtifacts({
    format,
    projectId: session.projectId,
    artifacts: session.artifacts,
    manifest: session.manifest,
  });
  return {
    ...session,
    exports: [...session.exports.slice(-20), pkg],
    history: [
      ...session.history,
      historyEntry("export", `Exported ${format} (${pkg.filename})`),
    ],
    updatedAt: new Date().toISOString(),
  };
}

/** Infrastructure sample instructions — no business logic. */
export function infrastructureSampleInstructions(
  phase: string,
): ArtifactCreationRequest["instructions"] {
  return [
    {
      name: "src",
      type: "folder",
      path: "src",
      generator: "uag",
      phase,
      folderMode: "merge",
    },
    {
      name: "docs",
      type: "folder",
      path: "docs",
      generator: "uag",
      phase,
      folderMode: "merge",
    },
    {
      name: "README",
      type: "documentation",
      path: "docs/README.md",
      generator: "uag",
      phase,
      templateFormat: "markdown",
      templateVars: { title: "Project Artifacts", phase },
      dependencies: ["uag:uag:docs"],
    },
    {
      name: "structure",
      type: "diagram",
      path: "docs/structure.mmd",
      generator: "uag",
      phase,
      templateFormat: "mermaid",
      templateVars: { title: "Artifact Tree", phase },
    },
    {
      name: "uag-config",
      type: "configuration",
      path: "uag.config.json",
      generator: "uag",
      phase,
      templateFormat: "json",
      templateVars: { title: "UAG Config", phase },
    },
    {
      name: "module-stub",
      type: "module",
      path: "src/modules/.keep",
      generator: "uag",
      phase,
      templateFormat: "text",
      templateBody: "placeholder module root — {{phase}}\n",
      templateVars: { phase },
    },
  ];
}
