import type {
  AssembledModule,
  AssemblyDependencyEdge,
  AssemblyValidationIssue,
  ProjectAssemblyInputs,
} from "../types";

export function validateAssembly(input: {
  inputs: ProjectAssemblyInputs;
  modules: AssembledModule[];
  edges: AssemblyDependencyEdge[];
  cycles: string[][];
  roadmapLength: number;
}): AssemblyValidationIssue[] {
  const issues: AssemblyValidationIssue[] = [];
  const { inputs, modules, edges, cycles, roadmapLength } = input;

  const packages = [
    ["requirements", inputs.requirements],
    ["useCases", inputs.useCases],
    ["domainModel", inputs.domainModel],
    ["engineeringSession", inputs.engineeringSession],
    ["buildPlan", inputs.buildPlan],
    ["backendPackage", inputs.backendPackage],
    ["databasePackage", inputs.databasePackage],
    ["apiPackage", inputs.apiPackage],
    ["frontendPackage", inputs.frontendPackage],
    ["qaPackage", inputs.qaPackage],
  ] as const;

  for (const [name, pkg] of packages) {
    if (!pkg) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_package",
        message: `Missing package: ${name}`,
        ref: null,
      });
    }
  }

  for (const cycle of cycles) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "circular_dependency",
      message: `Circular dependency: ${cycle.join(" → ")}`,
      ref: cycle[0] ?? null,
    });
  }

  const ids = new Set(modules.map((m) => m.id));
  for (const e of edges) {
    if (e.from.startsWith("ASM-") && !ids.has(e.from)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "broken_dependency",
        message: `Broken dependency from ${e.from}`,
        ref: e.from,
      });
    }
    if (e.to.startsWith("ASM-") && !ids.has(e.to)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "broken_dependency",
        message: `Broken dependency to ${e.to}`,
        ref: e.to,
      });
    }
  }

  const nameLayer = new Map<string, AssembledModule[]>();
  for (const m of modules) {
    const key = `${m.layer}:${m.name.toLowerCase()}`;
    const list = nameLayer.get(key) ?? [];
    list.push(m);
    nameLayer.set(key, list);
  }
  for (const [, list] of nameLayer) {
    if (list.length > 1) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "duplicate_module",
        message: `Duplicate module ${list[0]!.name} in ${list[0]!.layer}`,
        ref: list[0]!.id,
      });
    }
  }

  const ownership = new Map<string, Set<string>>();
  for (const m of modules) {
    if (!m.ownerContextId) continue;
    const set = ownership.get(m.ownerContextId) ?? new Set();
    set.add(m.layer);
    ownership.set(m.ownerContextId, set);
  }

  for (const m of modules) {
    if (
      (m.layer === "backend" || m.layer === "database" || m.layer === "api") &&
      !m.ownerContextId
    ) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_context",
        message: `Module ${m.name} missing ownership context`,
        ref: m.id,
      });
    }
  }

  // Conflicting ownership: same source claimed by incompatible layers incorrectly
  const backendBySource = new Map(
    inputs.backendPackage.modules.map((m) => [m.boundedContextId, m.id]),
  );
  for (const resource of inputs.apiPackage.resources) {
    if (
      resource.ownerContextId &&
      backendBySource.has(resource.ownerContextId) === false &&
      inputs.domainModel.boundedContexts.every(
        (c) => c.id !== resource.ownerContextId,
      )
    ) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "conflicting_ownership",
        message: `API resource ${resource.name} ownership context not in Domain Model`,
        ref: resource.id,
      });
    }
  }

  if (roadmapLength === 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "broken_roadmap",
      message: "Build Plan has no phases for assembly roadmap",
      ref: null,
    });
  }

  for (const screen of inputs.frontendPackage.screens) {
    for (const rid of screen.sourceResourceIds) {
      if (!inputs.apiPackage.resources.some((r) => r.id === rid)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: "error",
          type: "broken_reference",
          message: `Frontend screen ${screen.name} references missing API resource ${rid}`,
          ref: screen.id,
        });
      }
    }
  }

  return issues;
}
