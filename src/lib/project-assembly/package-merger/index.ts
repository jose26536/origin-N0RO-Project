import type { ProjectAssemblyInputs, AssembledModule } from "../types";

/**
 * Merge modules from approved packages only — never invent.
 */
export function mergePackages(input: ProjectAssemblyInputs): AssembledModule[] {
  const modules: AssembledModule[] = [];

  for (const mod of input.backendPackage.modules) {
    modules.push({
      id: `ASM-BE-${mod.id}`,
      name: mod.name,
      layer: "backend",
      sourceId: mod.id,
      purpose: mod.purpose,
      ownerContextId: mod.boundedContextId,
      dependencies: mod.dependencies.map((d) => `ASM-BE-${d}`),
    });
  }

  const dbContexts = new Map<string, string>();
  for (const e of input.databasePackage.entities) {
    if (!dbContexts.has(e.ownerContextId)) {
      dbContexts.set(e.ownerContextId, e.ownerContextName);
    }
  }
  for (const [ctxId, ctxName] of dbContexts) {
    modules.push({
      id: `ASM-DB-${ctxId}`,
      name: `${ctxName} Data Context`,
      layer: "database",
      sourceId: ctxId,
      purpose: `Database ownership context for ${ctxName}`,
      ownerContextId: ctxId,
      dependencies: [],
    });
  }

  for (const resource of input.apiPackage.resources) {
    modules.push({
      id: `ASM-API-${resource.id}`,
      name: resource.name,
      layer: "api",
      sourceId: resource.id,
      purpose: resource.purpose,
      ownerContextId: resource.ownerContextId,
      dependencies: resource.entityId
        ? [`ASM-DB-${resource.ownerContextId}`]
        : [],
    });
  }

  for (const screen of input.frontendPackage.screens) {
    modules.push({
      id: `ASM-FE-${screen.id}`,
      name: screen.name,
      layer: "frontend",
      sourceId: screen.id,
      purpose: screen.purpose,
      ownerContextId: null,
      dependencies: screen.sourceResourceIds.map((id) => `ASM-API-${id}`),
    });
  }

  for (const surface of input.qaPackage.surfaces) {
    modules.push({
      id: `ASM-QA-${surface.id}`,
      name: surface.name,
      layer: "qa",
      sourceId: surface.id,
      purpose: surface.purpose,
      ownerContextId: null,
      dependencies: [
        ...surface.sourceModuleIds.map((id) => `ASM-BE-${id}`),
        ...surface.sourceResourceIds.map((id) => `ASM-API-${id}`),
        ...surface.sourceScreenIds.map((id) => `ASM-FE-${id}`),
      ],
    });
  }

  return modules;
}
