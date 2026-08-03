import type { BackendModuleSpec, BackendPackagePayload } from "@/lib/backend-package";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { GeneratedFile, ModuleGeneration } from "../types";
import { changeToken, fileId, kebab, pascal } from "../util";

const LAYERS = [
  "application",
  "domain",
  "infrastructure",
  "presentation",
  "shared",
] as const;

/** Per-module layered source from approved Backend Package modules. */
export function generateModuleFiles(input: {
  backendPackage: BackendPackagePayload;
  domainModel: DomainModelPackagePayload;
  regeneratedModuleIds: Set<string>;
}): { modules: ModuleGeneration[]; files: GeneratedFile[] } {
  const modules: ModuleGeneration[] = [];
  const files: GeneratedFile[] = [];

  const sorted = [...input.backendPackage.modules].sort(
    (a, b) => a.implementationOrder - b.implementationOrder || a.id.localeCompare(b.id),
  );

  for (const mod of sorted) {
    const regenerated = input.regeneratedModuleIds.has(mod.id);
    const moduleFiles = layerFilesForModule(mod, input.domainModel);
    const token = changeToken([
      mod.id,
      mod.name,
      ...mod.ownedEntities,
      ...mod.dependencies,
      String(mod.implementationOrder),
    ]);

    modules.push({
      id: `impl-mod-${mod.id}`,
      name: mod.name,
      sourceModuleId: mod.id,
      layers: [...LAYERS],
      fileIds: moduleFiles.map((f) => f.id),
      entityIds: [...mod.ownedEntities],
      changeToken: token,
      regenerated,
    });

    if (regenerated) {
      files.push(...moduleFiles.map((f) => ({ ...f, moduleId: mod.id })));
    } else {
      // Still include files for full workspace export; mark via module.regenerated
      files.push(...moduleFiles.map((f) => ({ ...f, moduleId: mod.id })));
    }
  }

  return { modules, files };
}

function layerFilesForModule(
  mod: BackendModuleSpec,
  domainModel: DomainModelPackagePayload,
): GeneratedFile[] {
  const base = `implementation/src/modules/${kebab(mod.name)}`;
  const Name = pascal(mod.name);
  const entityNames = mod.ownedEntities
    .map((id) => domainModel.entities.find((e) => e.id === id)?.name)
    .filter(Boolean) as string[];

  const out: GeneratedFile[] = [];

  for (const layer of LAYERS) {
    const path = `${base}/${layer}/index.ts`;
    out.push({
      id: fileId(path),
      path,
      language: "typescript",
      moduleId: mod.id,
      layer,
      kind: "module_layer",
      sourceIds: [mod.id, ...mod.ownedEntities],
      changeToken: changeToken([mod.id, layer, ...mod.ownedEntities]),
      content: layerIndex(mod, Name, layer, entityNames),
    });
  }

  out.push({
    id: fileId(`${base}/index.ts`),
    path: `${base}/index.ts`,
    language: "typescript",
    moduleId: mod.id,
    layer: "shared",
    kind: "module_barrel",
    sourceIds: [mod.id],
    changeToken: changeToken([mod.id, "barrel"]),
    content: [
      `/** Module ${mod.name} (${mod.id}) — ${mod.purpose} */`,
      `export * as application from "./application";`,
      `export * as domain from "./domain";`,
      `export * as infrastructure from "./infrastructure";`,
      `export * as presentation from "./presentation";`,
      `export * as shared from "./shared";`,
      ``,
    ].join("\n"),
  });

  return out;
}

function layerIndex(
  mod: BackendModuleSpec,
  Name: string,
  layer: (typeof LAYERS)[number],
  entityNames: string[],
): string {
  const entityList = entityNames.length
    ? entityNames.map((n) => ` * - ${n}`).join("\n")
    : " * - (entities linked via Domain Model ids)";
  return [
    `/**`,
    ` * ${Name} — ${layer} layer`,
    ` * Source module: ${mod.id}`,
    ` * Purpose: ${mod.purpose}`,
    ` * Owned entities:`,
    entityList,
    ` * Responsibilities: ${mod.responsibilities.slice(0, 5).join("; ") || "from Backend Package"}`,
    ` */`,
    `export const ${Name}${pascal(layer)}Layer = {`,
    `  moduleId: "${mod.id}",`,
    `  layer: "${layer}",`,
    `  name: "${mod.name}",`,
    `} as const;`,
    ``,
  ].join("\n");
}
