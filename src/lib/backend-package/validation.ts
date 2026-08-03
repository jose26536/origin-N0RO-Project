import type {
  BackendModuleSpec,
  BackendValidationIssue,
  ModuleDependencyEdge,
} from "./types";

export function validateBackendPackage(input: {
  modules: BackendModuleSpec[];
  edges: ModuleDependencyEdge[];
  cycles: string[][];
  prerequisitesOk: boolean;
  missingPrerequisites: string[];
}): BackendValidationIssue[] {
  const issues: BackendValidationIssue[] = [];

  if (!input.prerequisitesOk) {
    for (const miss of input.missingPrerequisites) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_prerequisite",
        message: `Missing approved prerequisite: ${miss}`,
        moduleId: null,
      });
    }
  }

  if (input.modules.length === 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "missing_module",
      message:
        "No modules discovered from Domain Model modules or bounded contexts.",
      moduleId: null,
    });
  }

  for (const cycle of input.cycles) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "circular_dependency",
      message: `Circular dependency: ${cycle.join(" → ")}`,
      moduleId: cycle[0] ?? null,
    });
  }

  for (const mod of input.modules) {
    if (mod.ownedEntities.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_entity",
        message: `Module ${mod.name} owns no entities`,
        moduleId: mod.id,
      });
    }
    if (mod.businessRules.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_business_rule",
        message: `Module ${mod.name} has no linked business rules`,
        moduleId: mod.id,
      });
    }
    if (mod.commands.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_command",
        message: `Module ${mod.name} has no commands`,
        moduleId: mod.id,
      });
    }
    if (mod.queries.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_query",
        message: `Module ${mod.name} has no queries`,
        moduleId: mod.id,
      });
    }
    if (mod.events.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_event",
        message: `Module ${mod.name} has no events`,
        moduleId: mod.id,
      });
    }
    if (mod.publicInterfaces.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_interface",
        message: `Module ${mod.name} has no public interfaces`,
        moduleId: mod.id,
      });
    }
    if (!mod.boundedContextId) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_module_ownership",
        message: `Module ${mod.name} missing bounded context ownership`,
        moduleId: mod.id,
      });
    }
  }

  const referenced = new Set(
    input.edges.flatMap((e) => [e.fromModuleId, e.toModuleId]),
  );
  for (const mod of input.modules) {
    if (
      mod.kind === "feature" &&
      !referenced.has(mod.id) &&
      mod.dependencies.length === 0 &&
      input.modules.length > 1
    ) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "unused_module",
        message: `Module ${mod.name} is not referenced by any dependency edge`,
        moduleId: mod.id,
      });
    }
  }

  return issues;
}
