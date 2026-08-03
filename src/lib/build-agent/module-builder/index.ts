import type {
  BuildAgentInputs,
  DiscoveredModule,
} from "../types";

/**
 * Discover modules ONLY from approved packages + assembled specification.
 * Never invent modules.
 */
export function discoverModules(input: BuildAgentInputs): {
  modules: DiscoveredModule[];
  sourcePackages: string[];
} {
  const modules: DiscoveredModule[] = [];
  const sourcePackages: string[] = [];
  const seen = new Set<string>();

  const push = (m: DiscoveredModule) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    modules.push(m);
  };

  // Spec modules are the assembly of approved packages — primary discovery surface
  for (const m of input.projectSpecification.specification.modules) {
    push({
      id: m.id,
      name: m.name,
      layer: m.layer,
      sourcePackage: "spec",
      sourceId: m.sourceId,
      purpose: m.purpose,
      dependencies: [...m.dependencies],
      changeToken: hashToken(`${m.id}|${m.purpose}|${m.dependencies.join(",")}`),
    });
  }

  if (input.backendPackage) {
    sourcePackages.push("backend");
    for (const mod of input.backendPackage.modules ?? []) {
      const id = `BE:${mod.id}`;
      if (seen.has(id) || modules.some((x) => x.sourceId === mod.id)) continue;
      push({
        id,
        name: mod.name,
        layer: "backend",
        sourcePackage: "backend",
        sourceId: mod.id,
        purpose: mod.purpose ?? mod.name,
        dependencies: (mod.dependencies ?? []).map(String),
        changeToken: hashToken(`be|${mod.id}|${mod.name}`),
      });
    }
  }

  if (input.databasePackage) {
    sourcePackages.push("database");
    for (const ent of input.databasePackage.entities ?? []) {
      const id = `DB:${ent.id}`;
      if (modules.some((x) => x.sourceId === ent.id || x.id === id)) continue;
      push({
        id,
        name: ent.name,
        layer: "database",
        sourcePackage: "database",
        sourceId: ent.id,
        purpose: ent.purpose ?? ent.name,
        dependencies: [...(ent.dependencies ?? [])],
        changeToken: hashToken(`db|${ent.id}|${ent.name}`),
      });
    }
  }

  if (input.apiPackage) {
    sourcePackages.push("api");
    for (const res of input.apiPackage.resources ?? []) {
      const id = `API:${res.id}`;
      if (modules.some((x) => x.sourceId === res.id || x.id === id)) continue;
      push({
        id,
        name: res.name,
        layer: "api",
        sourcePackage: "api",
        sourceId: res.id,
        purpose: res.purpose ?? res.name,
        dependencies: res.entityId ? [res.entityId] : [],
        changeToken: hashToken(`api|${res.id}|${res.name}`),
      });
    }
  }

  if (input.frontendPackage) {
    sourcePackages.push("frontend");
    for (const screen of input.frontendPackage.screens ?? []) {
      const id = `FE:${screen.id}`;
      if (modules.some((x) => x.sourceId === screen.id || x.id === id)) continue;
      push({
        id,
        name: screen.name,
        layer: "frontend",
        sourcePackage: "frontend",
        sourceId: screen.id,
        purpose: screen.purpose ?? screen.name,
        dependencies: [...(screen.sourceResourceIds ?? [])],
        changeToken: hashToken(`fe|${screen.id}|${screen.name}`),
      });
    }
  }

  if (input.qaPackage) {
    sourcePackages.push("qa");
  }

  return { modules, sourcePackages };
}

function hashToken(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `tok_${Math.abs(h).toString(36)}`;
}
