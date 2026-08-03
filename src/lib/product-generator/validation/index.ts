import { findDuplicateArtifactIds } from "../artifact-registry";
import {
  detectGeneratorCycles,
  findMissingDependencies,
} from "../dependency-resolver";
import type {
  ArtifactRecord,
  ExecutionGraphNode,
  GeneratorDefinition,
  GeneratorNodeState,
  ValidationIssue,
} from "../types";

export function validateGenerationKernel(input: {
  registry: GeneratorDefinition[];
  nodes: ExecutionGraphNode[];
  states: GeneratorNodeState[];
  artifacts: ArtifactRecord[];
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  let i = 1;
  const push = (
    type: ValidationIssue["type"],
    severity: ValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `PGV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  for (const cycle of detectGeneratorCycles(input.nodes)) {
    push(
      "cyclic_dependency",
      "error",
      `Cyclic generator dependency: ${cycle.join(" → ")}`,
      cycle,
    );
  }

  for (const miss of findMissingDependencies(input.registry)) {
    push(
      "invalid_dependency",
      "error",
      `Missing generator dependency ${miss}`,
      [miss],
    );
  }

  for (const dupe of findDuplicateArtifactIds(input.artifacts)) {
    push("duplicate_artifact", "error", `Duplicate artifact id ${dupe}`, [
      dupe,
    ]);
  }

  for (const state of input.states) {
    if (state.status === "completed" && state.artifactIds.length === 0) {
      push(
        "missing_artifact",
        "error",
        `Generator ${state.generatorId} completed without artifacts`,
        [state.generatorId],
      );
    }
    const def = input.registry.find((g) => g.id === state.generatorId);
    if (!def) {
      push(
        "generator_mismatch",
        "error",
        `Run state references unknown generator ${state.generatorId}`,
        [state.generatorId],
      );
    }
    for (const dep of def?.dependencies ?? []) {
      const depState = input.states.find((s) => s.generatorId === dep);
      if (
        state.status === "completed" &&
        depState &&
        depState.status !== "completed" &&
        depState.status !== "skipped"
      ) {
        push(
          "missing_prerequisite",
          "error",
          `${state.generatorId} completed before prerequisite ${dep}`,
          [state.generatorId, dep],
        );
      }
    }
  }

  for (const art of input.artifacts) {
    if (!input.registry.some((g) => g.id === art.generatorId)) {
      push(
        "generator_mismatch",
        "warning",
        `Artifact ${art.id} references unregistered generator ${art.generatorId}`,
        [art.id],
      );
    }
  }

  return issues;
}
