import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type {
  AggregateSpec,
  DatabaseEntitySpec,
  DatabaseRelationshipSpec,
  LifecycleSpec,
  ReadModelSpec,
} from "./types";

/**
 * Discover database architecture elements exclusively from Domain Model.
 * Never invent entities, relationships, or ownership.
 */
export function discoverDatabaseModel(domainModel: DomainModelPackagePayload): {
  entities: DatabaseEntitySpec[];
  aggregates: AggregateSpec[];
  valueObjects: DatabaseEntitySpec[];
  relationships: DatabaseRelationshipSpec[];
  readModels: ReadModelSpec[];
  writeModels: Array<{ entityId: string; name: string; commands: string[] }>;
  events: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  commands: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  queries: Array<{ id: string; name: string; relatedEntityIds: string[] }>;
  lifecycles: LifecycleSpec[];
  cycles: string[][];
} {
  const contextName = new Map(
    domainModel.boundedContexts.map((c) => [c.id, c.name]),
  );

  const entities: DatabaseEntitySpec[] = domainModel.entities.map((e) => {
    const deps = domainModel.relationships
      .filter((r) => r.fromEntityId === e.id)
      .map((r) => r.toEntityId);
    const inbound = domainModel.relationships
      .filter((r) => r.toEntityId === e.id)
      .map((r) => r.fromEntityId);
    const sharedUsage = [...new Set([...deps, ...inbound])].filter(
      (id) => id !== e.id,
    );

    return {
      id: e.id,
      name: e.name,
      kind: e.kind,
      purpose: e.purpose || e.description,
      ownerContextId: e.boundedContextId,
      ownerContextName: contextName.get(e.boundedContextId) ?? "Unknown",
      dependencies: [...new Set(deps)],
      sharedUsage,
      lifecycle: ensureLifecycleStages(
        e.lifecycle.length
          ? [...e.lifecycle]
          : ["created", "updated", "archived", "deleted"],
      ),
      businessRuleIds: [...e.businessRuleIds],
      relatedRequirements: [...e.relatedRequirements],
      relatedUseCases: [...e.relatedUseCases],
      fieldCount: e.fields.length,
      relationshipIds: [...e.relationshipIds],
    };
  });

  const valueObjects = entities.filter((e) => e.kind === "value_object");
  const aggregateRoots = entities.filter((e) => e.kind === "aggregate_root");

  const aggregates: AggregateSpec[] = aggregateRoots.map((root) => {
    const memberIds = domainModel.relationships
      .filter(
        (r) =>
          r.fromEntityId === root.id &&
          (r.type === "composition" || r.type === "aggregation"),
      )
      .map((r) => r.toEntityId);
    return {
      id: `AGG-${root.id}`,
      rootEntityId: root.id,
      rootName: root.name,
      memberEntityIds: [...new Set(memberIds)],
      ownerContextId: root.ownerContextId,
    };
  });

  const relationships: DatabaseRelationshipSpec[] = domainModel.relationships.map(
    (r) => {
      const from = entities.find((e) => e.id === r.fromEntityId);
      const to = entities.find((e) => e.id === r.toEntityId);
      return {
        id: r.id,
        type: r.type,
        fromEntityId: r.fromEntityId,
        toEntityId: r.toEntityId,
        label: r.label,
        fromOwnerContextId: from?.ownerContextId ?? null,
        toOwnerContextId: to?.ownerContextId ?? null,
      };
    },
  );

  const readModels: ReadModelSpec[] = domainModel.queries.map((q) => ({
    id: `RM-${q.id}`,
    name: q.readModel || q.name,
    description: q.description,
    sourceQueryId: q.id,
    relatedEntityIds: [...q.relatedEntityIds],
    kind: classifyReadModel(q.readModel || q.name),
  }));

  const writeModels = entities
    .filter((e) => e.kind === "entity" || e.kind === "aggregate_root")
    .map((e) => ({
      entityId: e.id,
      name: `${e.name} Write Model`,
      commands: domainModel.commands
        .filter((c) => c.relatedEntityIds.includes(e.id))
        .map((c) => c.id),
    }));

  const events = domainModel.events.map((e) => ({
    id: e.id,
    name: e.name,
    relatedEntityIds: [...e.relatedEntityIds],
  }));
  const commands = domainModel.commands.map((c) => ({
    id: c.id,
    name: c.name,
    relatedEntityIds: [...c.relatedEntityIds],
  }));
  const queries = domainModel.queries.map((q) => ({
    id: q.id,
    name: q.name,
    relatedEntityIds: [...q.relatedEntityIds],
  }));

  const lifecycles: LifecycleSpec[] = entities.map((e) => ({
    entityId: e.id,
    entityName: e.name,
    stages: ensureLifecycleStages(e.lifecycle),
    retention: "Retain per approved compliance / business constraints",
    audit: "Audit create/update/archive/delete transitions",
  }));

  const cycles = detectRelationCycles(
    entities.map((e) => e.id),
    relationships,
  );

  return {
    entities,
    aggregates,
    valueObjects,
    relationships,
    readModels,
    writeModels,
    events,
    commands,
    queries,
    lifecycles,
    cycles,
  };
}

function classifyReadModel(
  name: string,
): ReadModelSpec["kind"] {
  const n = name.toLowerCase();
  if (n.includes("dashboard")) return "dashboard";
  if (n.includes("report")) return "report";
  if (n.includes("notif")) return "notification";
  if (n.includes("analytic")) return "analytics";
  if (n.includes("search")) return "search";
  return "query";
}

function ensureLifecycleStages(stages: string[]): string[] {
  const required = ["created", "updated", "archived", "deleted"];
  const lower = new Set(stages.map((s) => s.toLowerCase()));
  const merged = [...stages];
  for (const stage of required) {
    if (![...lower].some((s) => s.includes(stage))) {
      merged.push(stage);
    }
  }
  return merged;
}

export function detectRelationCycles(
  entityIds: string[],
  relationships: DatabaseRelationshipSpec[],
): string[][] {
  const adj = new Map<string, string[]>();
  for (const id of entityIds) adj.set(id, []);
  for (const r of relationships) {
    adj.get(r.fromEntityId)?.push(r.toEntityId);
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

  for (const id of entityIds) dfs(id);
  return cycles;
}
