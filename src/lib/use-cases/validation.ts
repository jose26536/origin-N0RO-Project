import type { SystemFlow, UseCase, UseCaseValidationIssue } from "./types";

export function validateUseCasesPackage(input: {
  useCases: UseCase[];
  systemFlows: SystemFlow[];
}): UseCaseValidationIssue[] {
  const issues: UseCaseValidationIssue[] = [];

  // Duplicates by normalized name
  const byName = new Map<string, string[]>();
  for (const uc of input.useCases) {
    const key = uc.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const list = byName.get(key) ?? [];
    list.push(uc.id);
    byName.set(key, list);
  }
  for (const [, ids] of byName) {
    if (ids.length < 2) continue;
    issues.push({
      id: `dup-${ids.join("-")}`,
      type: "duplicate_use_case",
      severity: "warning",
      useCaseIds: ids,
      summary: `Duplicate use case names: ${ids.join(", ")}`,
    });
  }

  // Missing actors
  for (const uc of input.useCases) {
    if (/^pending|^unknown/i.test(uc.primaryActor)) {
      issues.push({
        id: `actor-${uc.id}`,
        type: "missing_actor",
        severity: "warning",
        useCaseIds: [uc.id],
        summary: `${uc.id} has no concrete primary actor`,
      });
    }
  }

  // Missing business rules
  for (const uc of input.useCases) {
    if (!uc.businessRules.length) {
      issues.push({
        id: `rule-${uc.id}`,
        type: "missing_business_rule",
        severity: "error",
        useCaseIds: [uc.id],
        summary: `${uc.id} has no business rules`,
      });
    }
  }

  // Circular flows via use-case dependencies
  const cycles = detectCycles(input.useCases);
  for (const cycle of cycles) {
    issues.push({
      id: `cycle-${cycle.join("-")}`,
      type: "circular_flow",
      severity: "error",
      useCaseIds: cycle,
      summary: `Circular use-case dependency: ${cycle.join(" → ")}`,
    });
  }

  // Impossible flows: flow references use cases that don't exist
  const ucIds = new Set(input.useCases.map((u) => u.id));
  for (const flow of input.systemFlows) {
    const missing = flow.relatedUseCaseIds.filter((id) => !ucIds.has(id));
    if (missing.length) {
      issues.push({
        id: `impossible-${flow.id}`,
        type: "impossible_flow",
        severity: "error",
        useCaseIds: missing,
        summary: `${flow.name} references missing use cases: ${missing.join(", ")}`,
      });
    }
    if (flow.relatedRequirementIds.length === 0) {
      issues.push({
        id: `impossible-orphan-${flow.id}`,
        type: "impossible_flow",
        severity: "error",
        useCaseIds: [],
        summary: `${flow.name} is not grounded in any requirement`,
      });
    }
  }

  return issues;
}

function detectCycles(useCases: UseCase[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const uc of useCases) adj.set(uc.id, [...uc.dependencies]);

  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string) {
    visiting.add(node);
    stack.push(node);
    for (const next of adj.get(node) ?? []) {
      if (!adj.has(next)) continue;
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

  for (const uc of useCases) {
    if (!visited.has(uc.id)) dfs(uc.id);
  }

  const seen = new Set<string>();
  return cycles.filter((c) => {
    const key = c.slice(0, -1).sort().join(">");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
