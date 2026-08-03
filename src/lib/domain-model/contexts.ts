import type { UseCase } from "@/lib/use-cases";
import type {
  BoundedContext,
  ContextMapLink,
  DomainCommand,
  DomainEntity,
  DomainEvent,
  DomainModule,
  DomainQuery,
} from "./types";

type ContextSeed = {
  name: string;
  match: RegExp;
  description: string;
};

const CONTEXTS: ContextSeed[] = [
  {
    name: "Authentication",
    match: /user|session|auth|login|register|email/i,
    description: "Identity and access",
  },
  {
    name: "Projects",
    match: /project|workspace|proposal/i,
    description: "Project lifecycle and commercial proposals",
  },
  {
    name: "Payments",
    match: /pay|invoice|billing|money/i,
    description: "Billing and monetary transactions",
  },
  {
    name: "Notifications",
    match: /notif|alert|message/i,
    description: "Outbound messaging",
  },
  {
    name: "Administration",
    match: /admin|permission|rbac|role/i,
    description: "Privileged operations",
  },
  {
    name: "AI",
    match: /\bai\b|assistant|generat|llm|model|prompt/i,
    description: "AI-assisted domain capabilities",
  },
];

export function buildBoundedContexts(
  entities: DomainEntity[],
  useCases: UseCase[],
): { contexts: BoundedContext[]; modules: DomainModule[] } {
  const contexts: BoundedContext[] = [];
  let i = 1;

  for (const seed of CONTEXTS) {
    const entityIds = entities
      .filter((e) => seed.match.test(e.name + e.description + e.purpose))
      .map((e) => e.id);
    const useCaseIds = useCases
      .filter((u) => seed.match.test(`${u.name} ${u.description}`))
      .map((u) => u.id);
    if (!entityIds.length && !useCaseIds.length) continue;

    const id = `CTX-${String(i).padStart(3, "0")}`;
    contexts.push({
      id,
      name: seed.name,
      description: seed.description,
      entityIds,
      useCaseIds,
    });
    for (const ent of entities) {
      if (entityIds.includes(ent.id) && !ent.boundedContextId) {
        ent.boundedContextId = id;
      }
    }
    i += 1;
  }

  // Assign leftovers to a Core context
  const orphans = entities.filter((e) => !e.boundedContextId);
  if (orphans.length) {
    const id = `CTX-${String(i).padStart(3, "0")}`;
    contexts.push({
      id,
      name: "Core",
      description: "Shared / unclustered domain concepts",
      entityIds: orphans.map((e) => e.id),
      useCaseIds: [],
    });
    for (const ent of orphans) ent.boundedContextId = id;
  }

  const modules: DomainModule[] = contexts.map((ctx, index) => ({
    id: `MOD-${String(index + 1).padStart(3, "0")}`,
    name: `${ctx.name} Module`,
    boundedContextId: ctx.id,
    entityIds: [...ctx.entityIds],
  }));

  return { contexts, modules };
}

export function buildContextMap(
  contexts: BoundedContext[],
  events: DomainEvent[],
  commands: DomainCommand[],
  queries: DomainQuery[],
  entities: DomainEntity[],
): ContextMapLink[] {
  const entityContext = new Map(
    entities.map((e) => [e.id, e.boundedContextId]),
  );
  const links: ContextMapLink[] = [];
  let i = 1;

  function link(
    via: ContextMapLink["via"],
    artifactId: string,
    label: string,
    entityIds: string[],
  ) {
    const ctxIds = [
      ...new Set(
        entityIds.map((id) => entityContext.get(id)).filter(Boolean) as string[],
      ),
    ];
    if (ctxIds.length < 2) return;
    const from = ctxIds[0];
    for (const to of ctxIds.slice(1)) {
      links.push({
        id: `CML-${String(i).padStart(3, "0")}`,
        fromContextId: from,
        toContextId: to,
        via,
        artifactId,
        label,
      });
      i += 1;
    }
  }

  for (const evt of events) {
    link("event", evt.id, evt.name, evt.relatedEntityIds);
  }
  for (const cmd of commands) {
    link("command", cmd.id, cmd.name, cmd.relatedEntityIds);
  }
  for (const qry of queries) {
    link("query", qry.id, qry.name, qry.relatedEntityIds);
  }

  return links;
}
