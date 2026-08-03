import type {
  DatabaseEntitySpec,
  DatabaseRelationshipSpec,
  DatabaseValidationIssue,
  ReadModelSpec,
} from "./types";

export function validateDatabasePackage(input: {
  entities: DatabaseEntitySpec[];
  relationships: DatabaseRelationshipSpec[];
  readModels: ReadModelSpec[];
  cycles: string[][];
  prerequisitesOk: boolean;
  missingPrerequisites: string[];
}): DatabaseValidationIssue[] {
  const issues: DatabaseValidationIssue[] = [];

  if (!input.prerequisitesOk) {
    for (const miss of input.missingPrerequisites) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_prerequisite",
        message: `Missing approved prerequisite: ${miss}`,
        entityId: null,
      });
    }
  }

  if (input.entities.length === 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "missing_entity",
      message: "No entities discovered from Domain Model.",
      entityId: null,
    });
  }

  for (const cycle of input.cycles) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "circular_relation",
      message: `Circular relation: ${cycle.join(" → ")}`,
      entityId: cycle[0] ?? null,
    });
  }

  const referenced = new Set(
    input.relationships.flatMap((r) => [r.fromEntityId, r.toEntityId]),
  );

  for (const rel of input.relationships) {
    const fromOk = input.entities.some((e) => e.id === rel.fromEntityId);
    const toOk = input.entities.some((e) => e.id === rel.toEntityId);
    if (!fromOk || !toOk) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_relation",
        message: `Relationship ${rel.id} references missing entity`,
        entityId: !fromOk ? rel.fromEntityId : rel.toEntityId,
      });
    }
  }

  for (const e of input.entities) {
    if (!e.ownerContextId) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_ownership",
        message: `Entity ${e.name} missing owner context`,
        entityId: e.id,
      });
    }
    if (e.ownerContextName === "Unknown") {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "broken_ownership",
        message: `Entity ${e.name} owner context unresolved`,
        entityId: e.id,
      });
    }
    if (e.businessRuleIds.length === 0 && e.kind !== "enum") {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_business_rule",
        message: `Entity ${e.name} has no linked business rules`,
        entityId: e.id,
      });
    }
    if (e.lifecycle.length === 0) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_lifecycle",
        message: `Entity ${e.name} missing lifecycle stages`,
        entityId: e.id,
      });
    }
    if (
      !referenced.has(e.id) &&
      input.entities.length > 1 &&
      e.kind !== "enum"
    ) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "unused_entity",
        message: `Entity ${e.name} is not referenced by any relationship`,
        entityId: e.id,
      });
    }
  }

  if (input.readModels.length === 0 && input.entities.length > 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "missing_read_model",
      message: "No read models discovered from Domain Model queries",
      entityId: null,
    });
  }

  return issues;
}
