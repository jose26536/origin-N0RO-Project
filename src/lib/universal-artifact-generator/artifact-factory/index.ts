import type {
  ArtifactInstruction,
  ArtifactKind,
  UniversalArtifact,
} from "../types";
import { checksumArtifact } from "../checksums";
import { buildMetadata } from "../metadata";
import {
  defaultTemplateBody,
  extensionForFormat,
  renderTemplate,
} from "../template-engine";
import { resolveFilePlacement } from "../file-engine";

export function artifactIdFor(path: string, generator: string): string {
  return `uag:${generator}:${path}`;
}

export function createArtifactFromInstruction(input: {
  instruction: ArtifactInstruction;
  startedAt: number;
  defaults?: {
    sourceRequirementIds?: string[];
    sourceUseCaseIds?: string[];
    sourceDomainEntityIds?: string[];
    engineeringDecisionIds?: string[];
    buildPlanPhaseId?: string | null;
  };
}): { artifact: UniversalArtifact; warnings: string[] } {
  const now = new Date().toISOString();
  const warnings: string[] = [];
  let content: string | null = input.instruction.content ?? null;
  let preferredExt: string | null = null;

  if (
    input.instruction.type === "template" ||
    input.instruction.templateFormat ||
    input.instruction.templateBody
  ) {
    const format = input.instruction.templateFormat ?? "text";
    preferredExt = extensionForFormat(format);
    const body =
      input.instruction.templateBody ??
      defaultTemplateBody(format, input.instruction.name);
    const rendered = renderTemplate({
      format,
      body,
      vars: {
        title: input.instruction.name,
        phase: input.instruction.phase,
        ...(input.instruction.templateVars ?? {}),
      },
    });
    content = rendered.content;
    warnings.push(...rendered.warnings);
  }

  const placement = resolveFilePlacement({
    path: input.instruction.path,
    name: input.instruction.name,
    preferredExtension:
      preferredExt ??
      (input.instruction.type === "folder" ? null : preferredExt),
  });

  const id = artifactIdFor(placement.path, input.instruction.generator);
  const executionTimeMs = Math.max(0, Date.now() - input.startedAt);
  const metadata = buildMetadata({
    instruction: { ...input.instruction, path: placement.path },
    generator: input.instruction.generator,
    executionTimeMs,
    defaults: input.defaults,
  });

  const version = 1;
  const checksum = checksumArtifact({
    id,
    name: placement.name,
    type: input.instruction.type,
    path: placement.path,
    content,
    version,
  });

  const artifact: UniversalArtifact = {
    id,
    name: placement.name,
    type: normalizeKind(input.instruction.type),
    generator: input.instruction.generator,
    version,
    phase: input.instruction.phase,
    dependencies: input.instruction.dependencies ?? [],
    checksum,
    metadata,
    history: [
      {
        id: crypto.randomUUID(),
        action: "created",
        note: `Created via UAG (${input.instruction.type})`,
        createdAt: now,
      },
    ],
    status: "created",
    content: input.instruction.type === "folder" ? null : content,
    createdAt: now,
    updatedAt: now,
  };

  return { artifact, warnings };
}

function normalizeKind(kind: ArtifactKind): ArtifactKind {
  return kind;
}
