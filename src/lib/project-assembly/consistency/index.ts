import type { ProjectAssemblyInputs, ProjectSpecification } from "../types";

export function checkConsistency(input: {
  inputs: ProjectAssemblyInputs;
  specification: ProjectSpecification;
}): string[] {
  const notes: string[] = [];
  const be = input.inputs.backendPackage.modules.length;
  const fe = input.inputs.frontendPackage.screens.length;
  const api = input.inputs.apiPackage.resources.length;
  const db = input.inputs.databasePackage.entities.length;
  const qa = input.inputs.qaPackage.surfaces.length;

  notes.push(
    `Package sizes — backend modules: ${be}, db entities: ${db}, api resources: ${api}, frontend screens: ${fe}, qa surfaces: ${qa}`,
  );
  notes.push(
    `Assembled modules: ${input.specification.modules.length}; readiness: ${input.specification.readiness.overall}`,
  );
  if (input.specification.dependencies.cycles.length) {
    notes.push(
      `Cycles detected: ${input.specification.dependencies.cycles.length}`,
    );
  } else {
    notes.push("No circular dependencies in assembled module graph");
  }
  return notes;
}
