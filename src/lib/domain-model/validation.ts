import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCase } from "@/lib/use-cases";
import type {
  DomainBusinessRule,
  DomainCoverage,
  DomainEntity,
  DomainRelationship,
  DomainValidationIssue,
} from "./types";

export function validateDomainModel(input: {
  entities: DomainEntity[];
  relationships: DomainRelationship[];
  businessRules: DomainBusinessRule[];
  functional: FunctionalRequirement[];
  useCases: UseCase[];
}): DomainValidationIssue[] {
  const issues: DomainValidationIssue[] = [];

  // Duplicates
  const byName = new Map<string, string[]>();
  for (const e of input.entities) {
    const key = e.name.toLowerCase();
    const list = byName.get(key) ?? [];
    list.push(e.id);
    byName.set(key, list);
  }
  for (const [, ids] of byName) {
    if (ids.length < 2) continue;
    issues.push({
      id: `dup-${ids.join("-")}`,
      type: "duplicate_entity",
      severity: "error",
      entityIds: ids,
      summary: `Duplicate entity names: ${ids.join(", ")}`,
    });
  }

  // Missing entities: FR with UC but no entity
  for (const req of input.functional) {
    const hasUc = input.useCases.some((u) =>
      u.relatedRequirements.includes(req.id),
    );
    const hasEnt = input.entities.some((e) =>
      e.relatedRequirements.includes(req.id),
    );
    if (hasUc && !hasEnt) {
      issues.push({
        id: `missing-${req.id}`,
        type: "missing_entity",
        severity: "warning",
        entityIds: [],
        summary: `Requirement ${req.id} has use cases but no discovered entity`,
      });
    }
  }

  // Invalid relationships
  const ids = new Set(input.entities.map((e) => e.id));
  for (const rel of input.relationships) {
    if (!ids.has(rel.fromEntityId) || !ids.has(rel.toEntityId)) {
      issues.push({
        id: `invalid-${rel.id}`,
        type: "invalid_relationship",
        severity: "error",
        entityIds: [rel.fromEntityId, rel.toEntityId].filter((id) =>
          ids.has(id),
        ),
        summary: `Relationship ${rel.id} references a missing entity`,
      });
    }
  }

  // Circular dependency among composition/aggregation edges
  const cycles = detectCycles(input.relationships.filter((r) =>
    r.type === "composition" || r.type === "aggregation" || r.type === "one_to_many",
  ));
  for (const cycle of cycles) {
    issues.push({
      id: `cycle-${cycle.join("-")}`,
      type: "circular_dependency",
      severity: "error",
      entityIds: cycle,
      summary: `Circular relationship dependency: ${cycle.join(" → ")}`,
    });
  }

  // Unused entities: no requirements and no use cases
  for (const e of input.entities) {
    if (e.relatedRequirements.length === 0 && e.relatedUseCases.length === 0) {
      issues.push({
        id: `unused-${e.id}`,
        type: "unused_entity",
        severity: "warning",
        entityIds: [e.id],
        summary: `${e.id} (${e.name}) has no related requirements or use cases`,
      });
    }
  }

  // Missing business rules on aggregate roots
  for (const e of input.entities.filter((x) => x.kind === "aggregate_root")) {
    const hasRule =
      e.businessRuleIds.length > 0 ||
      input.businessRules.some((r) => r.relatedEntityIds.includes(e.id));
    if (!hasRule) {
      issues.push({
        id: `norule-${e.id}`,
        type: "missing_business_rule",
        severity: "warning",
        entityIds: [e.id],
        summary: `Aggregate ${e.name} has no linked business rules`,
      });
    }
  }

  return issues;
}

export function analyzeDomainCoverage(input: {
  functional: FunctionalRequirement[];
  useCases: UseCase[];
  entities: DomainEntity[];
}): DomainCoverage {
  const requirementsWithEntities = input.functional
    .map((r) => r.id)
    .filter((id) =>
      input.entities.some((e) => e.relatedRequirements.includes(id)),
    );
  const requirementsWithoutEntities = input.functional
    .map((r) => r.id)
    .filter((id) => !requirementsWithEntities.includes(id));

  const useCasesWithEntities = input.useCases
    .map((u) => u.id)
    .filter((id) =>
      input.entities.some((e) => e.relatedUseCases.includes(id)),
    );
  const useCasesWithoutEntities = input.useCases
    .map((u) => u.id)
    .filter((id) => !useCasesWithEntities.includes(id));

  const total =
    input.functional.length + input.useCases.length || 1;
  const covered =
    requirementsWithEntities.length + useCasesWithEntities.length;
  const coveragePercent = Math.round((covered / total) * 100);

  return {
    requirementsWithEntities,
    requirementsWithoutEntities,
    useCasesWithEntities,
    useCasesWithoutEntities,
    coveragePercent,
  };
}

function detectCycles(
  relationships: DomainRelationship[],
): string[][] {
  const adj = new Map<string, string[]>();
  for (const rel of relationships) {
    const list = adj.get(rel.fromEntityId) ?? [];
    list.push(rel.toEntityId);
    adj.set(rel.fromEntityId, list);
  }

  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string) {
    visiting.add(node);
    stack.push(node);
    for (const next of adj.get(node) ?? []) {
      if (visiting.has(next)) {
        const idx = stack.indexOf(next);
        if (idx >= 0) cycles.push(stack.slice(idx).concat(next));
        continue;
      }
      if (!visited.has(next)) dfs(next);
    }
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const node of adj.keys()) {
    if (!visited.has(node)) dfs(node);
  }

  const seen = new Set<string>();
  return cycles.filter((c) => {
    const key = c.slice(0, -1).sort().join(">");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
