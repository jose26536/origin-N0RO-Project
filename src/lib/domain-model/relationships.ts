import type { DomainEntity, DomainRelationship, RelationshipType } from "./types";

type RelRule = {
  from: string;
  to: string;
  type: RelationshipType;
  label: string;
};

const RULES: RelRule[] = [
  { from: "User", to: "Session", type: "one_to_many", label: "has sessions" },
  { from: "User", to: "Project", type: "one_to_many", label: "owns projects" },
  { from: "Project", to: "Proposal", type: "one_to_many", label: "has proposals" },
  { from: "Proposal", to: "Invoice", type: "one_to_one", label: "may produce invoice" },
  { from: "Invoice", to: "Payment", type: "one_to_many", label: "receives payments" },
  { from: "User", to: "Notification", type: "one_to_many", label: "receives notifications" },
  { from: "User", to: "AdminAction", type: "one_to_many", label: "performs admin actions" },
  { from: "Project", to: "User", type: "many_to_many", label: "has members" },
  { from: "Payment", to: "Money", type: "composition", label: "amount as Money" },
  { from: "Invoice", to: "Money", type: "composition", label: "total as Money" },
  { from: "User", to: "Email", type: "composition", label: "identity email" },
  { from: "User", to: "UserStatus", type: "aggregation", label: "status" },
  { from: "Project", to: "ProjectStatus", type: "aggregation", label: "status" },
  { from: "Payment", to: "PaymentStatus", type: "aggregation", label: "status" },
];

export function buildRelationships(
  entities: DomainEntity[],
): DomainRelationship[] {
  const byName = new Map(entities.map((e) => [e.name, e]));
  const relationships: DomainRelationship[] = [];
  let i = 1;

  for (const rule of RULES) {
    const from = byName.get(rule.from);
    const to = byName.get(rule.to);
    if (!from || !to) continue;

    const id = `REL-${String(i).padStart(3, "0")}`;
    relationships.push({
      id,
      type: rule.type,
      fromEntityId: from.id,
      toEntityId: to.id,
      label: rule.label,
      relatedRequirements: [
        ...new Set([...from.relatedRequirements, ...to.relatedRequirements]),
      ],
      relatedUseCases: [
        ...new Set([...from.relatedUseCases, ...to.relatedUseCases]),
      ],
    });
    from.relationshipIds.push(id);
    to.relationshipIds.push(id);
    i += 1;
  }

  return relationships;
}
