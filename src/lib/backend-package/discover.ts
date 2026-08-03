import type {
  DomainModelPackagePayload,
  DomainModule,
  BoundedContext,
} from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type {
  BackendModuleSpec,
  ModuleDependencyEdge,
  ModuleKind,
} from "./types";

/**
 * Discover backend modules exclusively from Domain Model modules / bounded contexts.
 * Never invent module names.
 */
export function discoverBackendModules(input: {
  domainModel: DomainModelPackagePayload;
  useCases: UseCasesPackagePayload;
}): {
  modules: BackendModuleSpec[];
  edges: ModuleDependencyEdge[];
  cycles: string[][];
} {
  const { domainModel, useCases } = input;
  const sourceModules =
    domainModel.modules.length > 0
      ? domainModel.modules
      : domainModel.boundedContexts.map(moduleFromContext);

  const modules = sourceModules.map((mod, index) =>
    enrichModule({
      mod,
      domainModel,
      useCases,
      order: index + 1,
    }),
  );

  const edges = buildDependencyEdges({
    modules,
    domainModel,
  });
  const cycles = detectCycles(modules.map((m) => m.id), edges);

  return { modules, edges, cycles };
}

function moduleFromContext(ctx: BoundedContext): DomainModule {
  return {
    id: `MOD-${ctx.id}`,
    name: `${ctx.name} Module`,
    boundedContextId: ctx.id,
    entityIds: [...ctx.entityIds],
  };
}

function enrichModule(input: {
  mod: DomainModule;
  domainModel: DomainModelPackagePayload;
  useCases: UseCasesPackagePayload;
  order: number;
}): BackendModuleSpec {
  const ctx = input.domainModel.boundedContexts.find(
    (c) => c.id === input.mod.boundedContextId,
  );
  const entities = input.domainModel.entities.filter((e) =>
    input.mod.entityIds.includes(e.id),
  );
  const entityIds = new Set(entities.map((e) => e.id));

  const businessRules = input.domainModel.businessRules
    .filter((r) => r.relatedEntityIds.some((id) => entityIds.has(id)))
    .map((r) => r.id);
  const commands = input.domainModel.commands
    .filter((c) => c.relatedEntityIds.some((id) => entityIds.has(id)))
    .map((c) => c.id);
  const queries = input.domainModel.queries
    .filter((q) => q.relatedEntityIds.some((id) => entityIds.has(id)))
    .map((q) => q.id);
  const events = input.domainModel.events
    .filter((e) => e.relatedEntityIds.some((id) => entityIds.has(id)))
    .map((e) => e.id);

  const useCaseIds = new Set<string>([
    ...(ctx?.useCaseIds ?? []),
    ...entities.flatMap((e) => e.relatedUseCases),
  ]);
  const requirementIds = new Set<string>(
    entities.flatMap((e) => e.relatedRequirements),
  );
  for (const uc of input.useCases.useCases) {
    if (useCaseIds.has(uc.id)) {
      for (const req of uc.relatedRequirements) requirementIds.add(req);
    }
  }

  const kind = classifyKind(input.mod.name, ctx?.name ?? "");
  const complexity = Math.min(
    10,
    Math.max(
      1,
      entities.length +
        Math.ceil(businessRules.length / 2) +
        Math.ceil(commands.length / 2),
    ),
  );

  return {
    id: input.mod.id,
    name: input.mod.name,
    kind,
    purpose:
      ctx?.description ||
      `Backend module for ${ctx?.name ?? input.mod.name} bounded context.`,
    responsibilities: [
      `Own domain entities: ${entities.map((e) => e.name).join(", ") || "none"}`,
      `Enforce business rules for ${ctx?.name ?? input.mod.name}`,
      `Expose module commands/queries/events declared in the domain model`,
    ],
    ownedEntities: entities.map((e) => e.id),
    businessRules,
    commands,
    queries,
    events,
    useCases: [...useCaseIds],
    requirements: [...requirementIds],
    dependencies: [],
    publicInterfaces: [
      ...commands.map((id) => `command:${id}`),
      ...queries.map((id) => `query:${id}`),
      ...events.map((id) => `event:${id}`),
    ],
    privateInterfaces: entities.map((e) => `entity:${e.id}`),
    complexity,
    priority: priorityFor(kind, complexity, input.order),
    implementationOrder: input.order,
    risk: complexity >= 8 ? "high" : complexity >= 5 ? "medium" : "low",
    boundedContextId: input.mod.boundedContextId,
  };
}

function classifyKind(moduleName: string, contextName: string): ModuleKind {
  const n = `${moduleName} ${contextName}`.toLowerCase();
  if (n.includes("core") || n.includes("shared")) return "shared";
  if (
    n.includes("infrastructure") ||
    n.includes("notification") ||
    n.includes("file")
  ) {
    return "infrastructure";
  }
  if (n.includes("authentication") || n.includes("administration")) {
    return "core";
  }
  return "feature";
}

function priorityFor(
  kind: ModuleKind,
  complexity: number,
  order: number,
): BackendModuleSpec["priority"] {
  if (kind === "core" || order === 1) return "critical";
  if (complexity >= 7) return "high";
  if (complexity >= 4) return "medium";
  return "low";
}

function buildDependencyEdges(input: {
  modules: BackendModuleSpec[];
  domainModel: DomainModelPackagePayload;
}): ModuleDependencyEdge[] {
  const byEntity = new Map<string, string>();
  for (const mod of input.modules) {
    for (const entityId of mod.ownedEntities) {
      byEntity.set(entityId, mod.id);
    }
  }

  const edges: ModuleDependencyEdge[] = [];
  const seen = new Set<string>();

  for (const rel of input.domainModel.relationships) {
    const fromMod = byEntity.get(rel.fromEntityId);
    const toMod = byEntity.get(rel.toEntityId);
    if (!fromMod || !toMod || fromMod === toMod) continue;
    const key = `${fromMod}->${toMod}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: `DEP-${edges.length + 1}`,
      fromModuleId: fromMod,
      toModuleId: toMod,
      reason: `Relationship ${rel.label || rel.type}`,
    });
  }

  for (const link of input.domainModel.contextMap) {
    const fromMod = input.modules.find(
      (m) => m.boundedContextId === link.fromContextId,
    );
    const toMod = input.modules.find(
      (m) => m.boundedContextId === link.toContextId,
    );
    if (!fromMod || !toMod || fromMod.id === toMod.id) continue;
    const key = `${fromMod.id}->${toMod.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: `DEP-${edges.length + 1}`,
      fromModuleId: fromMod.id,
      toModuleId: toMod.id,
      reason: `Context map via ${link.via}`,
    });
  }

  // Fill module.dependencies from edges
  const deps = new Map<string, string[]>();
  for (const e of edges) {
    const list = deps.get(e.fromModuleId) ?? [];
    list.push(e.toModuleId);
    deps.set(e.fromModuleId, list);
  }
  for (const mod of input.modules) {
    mod.dependencies = [...new Set(deps.get(mod.id) ?? [])];
  }

  return edges;
}

export function detectCycles(
  nodeIds: string[],
  edges: ModuleDependencyEdge[],
): string[][] {
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);
  for (const e of edges) {
    adj.get(e.fromModuleId)?.push(e.toModuleId);
  }

  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string) {
    if (visiting.has(node)) {
      const idx = stack.indexOf(node);
      if (idx >= 0) cycles.push([...stack.slice(idx), node]);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    stack.push(node);
    for (const next of adj.get(node) ?? []) dfs(next);
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const id of nodeIds) dfs(id);
  return cycles;
}
