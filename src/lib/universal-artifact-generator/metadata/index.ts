import type { ArtifactMetadata, ArtifactInstruction } from "../types";

export function buildMetadata(input: {
  instruction: ArtifactInstruction;
  generator: ArtifactInstruction["generator"];
  executionTimeMs: number;
  defaults?: {
    sourceRequirementIds?: string[];
    sourceUseCaseIds?: string[];
    sourceDomainEntityIds?: string[];
    engineeringDecisionIds?: string[];
    buildPlanPhaseId?: string | null;
  };
}): ArtifactMetadata {
  const ext = extensionFromPath(input.instruction.path);
  return {
    sourceRequirementIds:
      input.instruction.metadata?.sourceRequirementIds ??
      input.defaults?.sourceRequirementIds ??
      [],
    sourceUseCaseIds:
      input.instruction.metadata?.sourceUseCaseIds ??
      input.defaults?.sourceUseCaseIds ??
      [],
    sourceDomainEntityIds:
      input.instruction.metadata?.sourceDomainEntityIds ??
      input.defaults?.sourceDomainEntityIds ??
      [],
    engineeringDecisionIds:
      input.instruction.metadata?.engineeringDecisionIds ??
      input.defaults?.engineeringDecisionIds ??
      [],
    buildPlanPhaseId:
      input.instruction.metadata?.buildPlanPhaseId ??
      input.defaults?.buildPlanPhaseId ??
      null,
    generatorId: input.generator,
    executionTimeMs: input.executionTimeMs,
    path: normalizePath(input.instruction.path),
    encoding: input.instruction.encoding ?? "utf-8",
    extension: ext,
    mimeHint: mimeFromExtension(ext),
    notes: input.instruction.metadata?.notes ?? [],
  };
}

export function normalizePath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/$/, "") || ".";
}

export function extensionFromPath(path: string): string | null {
  const base = path.split("/").pop() ?? "";
  const idx = base.lastIndexOf(".");
  if (idx <= 0) return null;
  return base.slice(idx + 1).toLowerCase();
}

export function mimeFromExtension(ext: string | null): string | null {
  if (!ext) return null;
  const map: Record<string, string> = {
    md: "text/markdown",
    json: "application/json",
    yml: "application/yaml",
    yaml: "application/yaml",
    ts: "text/typescript",
    js: "text/javascript",
    sql: "application/sql",
    mmd: "text/vnd.mermaid",
    puml: "text/x-plantuml",
    html: "text/html",
    css: "text/css",
    txt: "text/plain",
  };
  return map[ext] ?? "application/octet-stream";
}

export function assertMetadataComplete(meta: ArtifactMetadata): string[] {
  const issues: string[] = [];
  if (!meta.path) issues.push("missing path");
  if (!meta.generatorId) issues.push("missing generatorId");
  if (meta.executionTimeMs < 0) issues.push("invalid executionTimeMs");
  return issues;
}
