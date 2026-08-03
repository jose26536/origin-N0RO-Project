import type {
  ArtifactType,
  GeneratorDefinition,
  GeneratorId,
  GeneratorResult,
} from "../types";
import {
  createArtifactsViaUag,
  toKernelArtifactRecords,
} from "@/lib/universal-artifact-generator";

export type KernelContext = {
  projectId: string;
  contextChecksum: string;
  currentPhase: string;
};

export type GeneratorHandler = {
  definition: GeneratorDefinition;
  execute: (ctx: KernelContext) => Promise<GeneratorResult>;
  validate: (ctx: KernelContext) => string[];
};

const ORDER: Array<{
  id: GeneratorId;
  label: string;
  dependencies: GeneratorId[];
  supportedArtifacts: ArtifactType[];
}> = [
  {
    id: "database",
    label: "Database Generator",
    dependencies: [],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "backend",
    label: "Backend Generator",
    dependencies: ["database"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "api",
    label: "API Generator",
    dependencies: ["backend", "database"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "frontend",
    label: "Frontend Generator",
    dependencies: ["api"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "qa",
    label: "QA Generator",
    dependencies: ["backend", "frontend", "api"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "documentation",
    label: "Documentation Generator",
    dependencies: ["backend", "frontend", "api", "database"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "cursor",
    label: "Cursor Generator",
    dependencies: ["documentation"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "claude",
    label: "Claude Generator",
    dependencies: ["documentation"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
  {
    id: "github",
    label: "GitHub Generator",
    dependencies: ["cursor", "claude", "documentation"],
    supportedArtifacts: ["manifest", "stub", "kernel_marker"],
  },
];

/**
 * Stub execute — kernel infrastructure only.
 * All artifacts are created exclusively through UAG.
 */
async function stubExecute(
  def: GeneratorDefinition,
  ctx: KernelContext,
): Promise<GeneratorResult> {
  const started = Date.now();
  const phase = ctx.currentPhase || "kernel";
  const viaUag = createArtifactsViaUag({
    projectId: ctx.projectId,
    phase,
    generator: def.id,
    instructions: [
      {
        name: `${def.id}-marker`,
        type: "generator_output",
        path: `kernel/${def.id}/marker.txt`,
        generator: def.id,
        phase,
        templateFormat: "text",
        templateBody:
          "{{title}} kernel marker — no software generated\nchecksum={{phase}}\n",
        templateVars: {
          title: def.label,
          phase: ctx.contextChecksum.slice(0, 12),
        },
        metadata: {
          notes: [`${def.label} via UAG`],
        },
      },
    ],
  });

  const kernelArts = toKernelArtifactRecords(viaUag.artifacts).map((a) =>
    a.type === "package_meta" || a.type === "stub"
      ? { ...a, type: "kernel_marker" as const }
      : a,
  );

  return {
    generatorId: def.id,
    status: viaUag.errors.length ? "failed" : "completed",
    artifacts: kernelArts,
    warnings: viaUag.warnings,
    errors: viaUag.errors,
    durationMs: Math.max(1, Date.now() - started),
    cacheHit: false,
  };
}

function stubValidate(def: GeneratorDefinition, ctx: KernelContext): string[] {
  const issues: string[] = [];
  if (!ctx.projectId) issues.push(`${def.id}: missing projectId in context`);
  if (!ctx.contextChecksum) issues.push(`${def.id}: missing context checksum`);
  return issues;
}

export function buildDefaultRegistry(): GeneratorHandler[] {
  return ORDER.map((row) => {
    const definition: GeneratorDefinition = {
      id: row.id,
      version: "0.1.0",
      label: row.label,
      dependencies: row.dependencies,
      supportedArtifacts: row.supportedArtifacts,
      status: "ready",
    };
    return {
      definition,
      execute: (ctx) => stubExecute(definition, ctx),
      validate: (ctx) => stubValidate(definition, ctx),
    };
  });
}

export function listGeneratorDefinitions(
  handlers: GeneratorHandler[] = buildDefaultRegistry(),
): GeneratorDefinition[] {
  return handlers.map((h) => h.definition);
}

export function findGenerator(
  id: GeneratorId,
  handlers: GeneratorHandler[] = buildDefaultRegistry(),
): GeneratorHandler | undefined {
  return handlers.find((h) => h.definition.id === id);
}
