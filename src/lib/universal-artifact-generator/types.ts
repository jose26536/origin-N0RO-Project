import type { GeneratorId } from "@/lib/product-generator";

export type UagSessionStatus =
  | "draft"
  | "review"
  | "approved"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "superseded"
  | "archived";

export type ArtifactKind =
  | "folder"
  | "file"
  | "module"
  | "configuration"
  | "documentation"
  | "diagram"
  | "manifest"
  | "template"
  | "binary"
  | "asset"
  | "package"
  | "tree"
  | "generator_output";

export type ArtifactLifecycle =
  | "pending"
  | "created"
  | "merged"
  | "replaced"
  | "skipped"
  | "failed"
  | "archived";

export type FolderMergeMode = "merge" | "replace" | "append" | "skip";

export type FileConflictPolicy =
  | "overwrite"
  | "skip"
  | "fail"
  | "version";

export type TemplateFormat =
  | "markdown"
  | "json"
  | "yaml"
  | "typescript"
  | "javascript"
  | "sql"
  | "mermaid"
  | "plantuml"
  | "html"
  | "css"
  | "text";

export type ExportFormat = "zip" | "json" | "markdown" | "internal_package";

export type ArtifactMetadata = {
  sourceRequirementIds: string[];
  sourceUseCaseIds: string[];
  sourceDomainEntityIds: string[];
  engineeringDecisionIds: string[];
  buildPlanPhaseId: string | null;
  generatorId: GeneratorId | "uag" | "kernel";
  executionTimeMs: number;
  path: string;
  encoding: "utf-8" | "base64";
  extension: string | null;
  mimeHint: string | null;
  notes: string[];
};

export type ArtifactHistoryEntry = {
  id: string;
  action: string;
  note: string;
  createdAt: string;
};

export type UniversalArtifact = {
  id: string;
  name: string;
  type: ArtifactKind;
  generator: GeneratorId | "uag" | "kernel";
  version: number;
  phase: string;
  dependencies: string[];
  checksum: string;
  metadata: ArtifactMetadata;
  history: ArtifactHistoryEntry[];
  status: ArtifactLifecycle;
  content: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ArtifactInstruction = {
  name: string;
  type: ArtifactKind;
  path: string;
  generator: GeneratorId | "uag" | "kernel";
  phase: string;
  dependencies?: string[];
  folderMode?: FolderMergeMode;
  conflictPolicy?: FileConflictPolicy;
  templateFormat?: TemplateFormat;
  templateBody?: string;
  templateVars?: Record<string, string>;
  content?: string | null;
  encoding?: "utf-8" | "base64";
  metadata?: Partial<
    Omit<ArtifactMetadata, "path" | "generatorId" | "executionTimeMs">
  >;
};

export type ArtifactCreationRequest = {
  projectId: string;
  phase: string;
  generator: GeneratorId | "uag" | "kernel";
  instructions: ArtifactInstruction[];
  sourceRequirementIds?: string[];
  sourceUseCaseIds?: string[];
  sourceDomainEntityIds?: string[];
  engineeringDecisionIds?: string[];
  buildPlanPhaseId?: string | null;
};

export type FolderNode = {
  path: string;
  name: string;
  children: string[];
  mode: FolderMergeMode;
};

export type ArtifactManifest = {
  version: number;
  generatedAt: string;
  projectId: string;
  phase: string;
  generator: string;
  artifacts: Array<{
    id: string;
    name: string;
    type: ArtifactKind;
    path: string;
    version: number;
    checksum: string;
    generator: string;
    phase: string;
    dependencies: string[];
  }>;
  dependencies: Array<{ from: string; to: string }>;
};

export type DependencyMap = {
  nodes: Array<{ id: string; name: string; type: ArtifactKind }>;
  edges: Array<{ id: string; from: string; to: string }>;
  producedBy: Record<string, string>;
  dependsOn: Record<string, string[]>;
  dependedBy: Record<string, string[]>;
};

export type ValidationIssue = {
  id: string;
  severity: "error" | "warning";
  type:
    | "duplicate_artifact"
    | "invalid_path"
    | "missing_dependency"
    | "invalid_manifest"
    | "checksum_mismatch"
    | "missing_metadata";
  message: string;
  artifactId: string | null;
};

export type ExportPackage = {
  format: ExportFormat;
  filename: string;
  contentType: string;
  body: string;
  artifactCount: number;
  checksum: string;
  createdAt: string;
};

export type UagSessionPayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: UagSessionStatus;
  productGenerationSessionId: string | null;
  productGenerationVersion: number | null;
  artifacts: UniversalArtifact[];
  folders: FolderNode[];
  manifest: ArtifactManifest | null;
  dependencyMap: DependencyMap;
  validation: ValidationIssue[];
  exports: ExportPackage[];
  history: ArtifactHistoryEntry[];
  comments: Array<{ id: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  supersedes: string | null;
};

export type UagOverview = {
  projectId: string;
  startupName: string;
  productGenerationSessionId: string | null;
  productGenerationVersion: number | null;
  productGenerationStatus: string | null;
  current: UagSessionPayload | null;
  history: Array<{
    id: string;
    version: number;
    status: UagSessionStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
