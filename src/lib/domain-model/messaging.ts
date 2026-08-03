import type { UseCase } from "@/lib/use-cases";
import type {
  DomainCommand,
  DomainEntity,
  DomainEvent,
  DomainQuery,
} from "./types";

export function discoverDomainEvents(
  useCases: UseCase[],
  entities: DomainEntity[],
): DomainEvent[] {
  const events: DomainEvent[] = [];
  let i = 1;

  for (const uc of useCases) {
    const verb = pastTense(uc.name);
    const relatedEntityIds = entities
      .filter((e) => e.relatedUseCases.includes(uc.id))
      .map((e) => e.id);
    events.push({
      id: `EVT-${String(i).padStart(3, "0")}`,
      name: verb,
      description: `Raised when use case ${uc.id} (${uc.name}) completes successfully`,
      relatedRequirements: [...uc.relatedRequirements],
      relatedUseCases: [uc.id],
      relatedEntityIds,
    });
    i += 1;

    // Lifecycle transition events from postconditions mentioning state words
    for (const post of uc.postConditions) {
      if (!/created|approved|paid|delivered|registered|sent|archived/i.test(post)) {
        continue;
      }
      const name = eventFromPhrase(post);
      if (!name || events.some((e) => e.name === name)) continue;
      events.push({
        id: `EVT-${String(i).padStart(3, "0")}`,
        name,
        description: `Implied by postcondition of ${uc.id}: ${post}`,
        relatedRequirements: [...uc.relatedRequirements],
        relatedUseCases: [uc.id],
        relatedEntityIds,
      });
      i += 1;
    }
  }

  return events;
}

export function discoverCommands(
  useCases: UseCase[],
  entities: DomainEntity[],
): DomainCommand[] {
  return useCases.map((uc, index) => {
    const relatedEntityIds = entities
      .filter((e) => e.relatedUseCases.includes(uc.id))
      .map((e) => e.id);
    return {
      id: `CMD-${String(index + 1).padStart(3, "0")}`,
      name: commandName(uc.name),
      description: `Command implied by use case ${uc.id}`,
      relatedRequirements: [...uc.relatedRequirements],
      relatedUseCases: [uc.id],
      relatedEntityIds,
    };
  });
}

export function discoverQueries(
  useCases: UseCase[],
  entities: DomainEntity[],
): DomainQuery[] {
  const queries: DomainQuery[] = [];
  let i = 1;

  for (const uc of useCases) {
    if (!/dashboard|get|view|list|overview|detail|notif/i.test(uc.name + uc.description)) {
      // Still emit a Get* for aggregate roots touched by the use case
      const roots = entities.filter(
        (e) =>
          e.kind === "aggregate_root" && e.relatedUseCases.includes(uc.id),
      );
      for (const root of roots.slice(0, 1)) {
        queries.push({
          id: `QRY-${String(i).padStart(3, "0")}`,
          name: `Get${root.name}`,
          description: `Read model for ${root.name} related to ${uc.id}`,
          readModel: `${root.name}ReadModel`,
          relatedRequirements: [...uc.relatedRequirements],
          relatedUseCases: [uc.id],
          relatedEntityIds: [root.id],
        });
        i += 1;
      }
      continue;
    }

    const relatedEntityIds = entities
      .filter((e) => e.relatedUseCases.includes(uc.id))
      .map((e) => e.id);
    queries.push({
      id: `QRY-${String(i).padStart(3, "0")}`,
      name: queryName(uc.name),
      description: `Query implied by use case ${uc.id}`,
      readModel: `${queryName(uc.name)}View`,
      relatedRequirements: [...uc.relatedRequirements],
      relatedUseCases: [uc.id],
      relatedEntityIds,
    });
    i += 1;
  }

  // Deduplicate by name
  const seen = new Set<string>();
  return queries.filter((q) => {
    if (seen.has(q.name)) return false;
    seen.add(q.name);
    return true;
  });
}

function commandName(useCaseName: string): string {
  const parts = useCaseName.replace(/[^a-zA-Z0-9 ]/g, "").split(/\s+/);
  return parts.map(capitalize).join("") || "ExecuteAction";
}

function queryName(useCaseName: string): string {
  if (/^get/i.test(useCaseName)) return commandName(useCaseName);
  return `Get${commandName(useCaseName)}`;
}

function pastTense(name: string): string {
  const base = commandName(name);
  if (/ed$/i.test(base)) return base;
  if (/e$/i.test(base)) return `${base}d`;
  return `${base}ed`;
}

function eventFromPhrase(phrase: string): string | null {
  if (/registered/i.test(phrase)) return "UserRegistered";
  if (/created/i.test(phrase)) return "ProjectCreated";
  if (/approved/i.test(phrase)) return "ProposalApproved";
  if (/paid|payment/i.test(phrase)) return "PaymentReceived";
  if (/delivered/i.test(phrase)) return "ProjectDelivered";
  if (/sent/i.test(phrase)) return "NotificationSent";
  return null;
}

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
