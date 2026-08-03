import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type {
  ApiContractSpec,
  ApiOperationKind,
  ApiOperationSpec,
  ApiResourceSpec,
  EventInterfaceSpec,
} from "./types";

/**
 * Discover API resources exclusively from Domain Model + Use Cases.
 * Never invent resource names beyond entity / context grounding.
 */
export function discoverApiResources(input: {
  domainModel: DomainModelPackagePayload;
  useCases: UseCasesPackagePayload;
}): {
  resources: ApiResourceSpec[];
  operations: ApiOperationSpec[];
  contracts: ApiContractSpec[];
  events: EventInterfaceSpec[];
  cycles: string[][];
  unusedCommandIds: string[];
  unusedQueryIds: string[];
} {
  const { domainModel, useCases } = input;
  const contextName = new Map(
    domainModel.boundedContexts.map((c) => [c.id, c.name]),
  );

  const resources: ApiResourceSpec[] = domainModel.entities
    .filter((e) => e.kind === "entity" || e.kind === "aggregate_root")
    .map((e) => {
      const commandIds = domainModel.commands
        .filter((c) => c.relatedEntityIds.includes(e.id))
        .map((c) => c.id);
      const queryIds = domainModel.queries
        .filter((q) => q.relatedEntityIds.includes(e.id))
        .map((q) => q.id);
      const useCaseIds = [
        ...new Set([
          ...e.relatedUseCases,
          ...(domainModel.boundedContexts.find((c) => c.id === e.boundedContextId)
            ?.useCaseIds ?? []),
        ]),
      ].filter((id) => useCases.useCases.some((uc) => uc.id === id));

      const operations = deriveOperations({ commandIds, queryIds, domainModel });

      return {
        id: `RES-${e.id}`,
        name: e.name,
        ownerContextId: e.boundedContextId,
        ownerContextName: contextName.get(e.boundedContextId) ?? "Unknown",
        entityId: e.id,
        useCaseIds,
        commandIds,
        queryIds,
        operations,
        purpose: e.purpose || e.description,
      };
    });

  // Context-level resources when a context has use cases but no entity resources yet
  for (const ctx of domainModel.boundedContexts) {
    const hasEntityResource = resources.some((r) => r.ownerContextId === ctx.id);
    if (hasEntityResource) continue;
    if (ctx.useCaseIds.length === 0 && ctx.entityIds.length === 0) continue;
    resources.push({
      id: `RES-CTX-${ctx.id}`,
      name: ctx.name,
      ownerContextId: ctx.id,
      ownerContextName: ctx.name,
      entityId: null,
      useCaseIds: [...ctx.useCaseIds],
      commandIds: [],
      queryIds: [],
      operations: ["read"],
      purpose: ctx.description || `API resource surface for ${ctx.name}`,
    });
  }

  const operations: ApiOperationSpec[] = [];
  const contracts: ApiContractSpec[] = [];

  for (const resource of resources) {
    for (const kind of resource.operations) {
      const opId = `OP-${resource.id}-${kind}`;
      const sourceIds =
        kind === "read" || kind === "search"
          ? resource.queryIds
          : kind === "event"
            ? domainModel.events
                .filter((ev) =>
                  resource.entityId
                    ? ev.relatedEntityIds.includes(resource.entityId)
                    : false,
                )
                .map((ev) => ev.id)
            : resource.commandIds;
      operations.push({
        id: opId,
        resourceId: resource.id,
        kind,
        name: `${kind} ${resource.name}`,
        sourceIds,
        description: `Architectural ${kind} operation for ${resource.name}`,
      });
    }

    contracts.push(
      {
        id: `CTR-${resource.id}-input`,
        resourceId: resource.id,
        kind: "input",
        name: `${resource.name} Input Contract`,
        description: "Architectural input contract — no DTO or schema",
      },
      {
        id: `CTR-${resource.id}-output`,
        resourceId: resource.id,
        kind: "output",
        name: `${resource.name} Output Contract`,
        description: "Architectural output contract — no DTO or schema",
      },
      {
        id: `CTR-${resource.id}-error`,
        resourceId: resource.id,
        kind: "error",
        name: `${resource.name} Error Contract`,
        description: "Architectural error contract",
      },
      {
        id: `CTR-${resource.id}-validation`,
        resourceId: resource.id,
        kind: "validation",
        name: `${resource.name} Validation Contract`,
        description: "Architectural validation contract",
      },
    );
  }

  const events: EventInterfaceSpec[] = domainModel.events.map((ev) => {
    const relatedResourceIds = resources
      .filter(
        (r) =>
          r.entityId &&
          ev.relatedEntityIds.includes(r.entityId),
      )
      .map((r) => r.id);
    return {
      id: `EVT-IF-${ev.id}`,
      name: ev.name,
      role: classifyEventRole(ev.name),
      relatedEventIds: [ev.id],
      relatedResourceIds,
      description: ev.description,
    };
  });

  for (const resource of resources) {
    if (resource.operations.includes("event")) {
      contracts.push({
        id: `CTR-${resource.id}-event`,
        resourceId: resource.id,
        kind: "event",
        name: `${resource.name} Event Contract`,
        description: "Architectural event contract — no broker binding",
      });
    }
  }

  const usedCommands = new Set(resources.flatMap((r) => r.commandIds));
  const usedQueries = new Set(resources.flatMap((r) => r.queryIds));
  const unusedCommandIds = domainModel.commands
    .map((c) => c.id)
    .filter((id) => !usedCommands.has(id));
  const unusedQueryIds = domainModel.queries
    .map((q) => q.id)
    .filter((id) => !usedQueries.has(id));

  const cycles = detectResourceCycles(resources, domainModel);

  return {
    resources,
    operations,
    contracts,
    events,
    cycles,
    unusedCommandIds,
    unusedQueryIds,
  };
}

function deriveOperations(input: {
  commandIds: string[];
  queryIds: string[];
  domainModel: DomainModelPackagePayload;
}): ApiOperationKind[] {
  const ops = new Set<ApiOperationKind>();
  if (input.queryIds.length) {
    ops.add("read");
    ops.add("search");
  }
  for (const id of input.commandIds) {
    const cmd = input.domainModel.commands.find((c) => c.id === id);
    const n = (cmd?.name ?? "").toLowerCase();
    if (n.includes("create") || n.includes("add") || n.includes("register")) {
      ops.add("create");
    } else if (n.includes("update") || n.includes("edit") || n.includes("change")) {
      ops.add("update");
    } else if (n.includes("delete") || n.includes("remove") || n.includes("archive")) {
      ops.add("delete");
    } else if (n.includes("bulk")) {
      ops.add("bulk");
    } else if (n.includes("async") || n.includes("queue")) {
      ops.add("async");
    } else {
      ops.add("update");
    }
  }
  if (input.domainModel.events.length && (input.commandIds.length || input.queryIds.length)) {
    ops.add("event");
  }
  if (ops.has("search") && input.queryIds.length > 2) {
    ops.add("streaming");
  }
  if (ops.size === 0) ops.add("read");
  return [...ops];
}

function classifyEventRole(
  name: string,
): EventInterfaceSpec["role"] {
  const n = name.toLowerCase();
  if (n.includes("subscri")) return "subscription";
  if (n.includes("notif")) return "notification";
  if (n.includes("consum") || n.includes("handle")) return "consumer";
  return "publisher";
}

function detectResourceCycles(
  resources: ApiResourceSpec[],
  domainModel: DomainModelPackagePayload,
): string[][] {
  const entityToResource = new Map(
    resources
      .filter((r) => r.entityId)
      .map((r) => [r.entityId!, r.id] as const),
  );
  const adj = new Map<string, string[]>();
  for (const r of resources) adj.set(r.id, []);

  for (const rel of domainModel.relationships) {
    const from = entityToResource.get(rel.fromEntityId);
    const to = entityToResource.get(rel.toEntityId);
    if (from && to && from !== to) {
      adj.get(from)?.push(to);
    }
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

  for (const r of resources) dfs(r.id);
  return cycles;
}
