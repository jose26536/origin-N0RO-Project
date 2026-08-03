import type {
  FunctionalRequirement,
  NonFunctionalRequirement,
  RequirementConflict,
} from "./types";
import { buildRequirementDependencyGraph } from "./dependency-graph";

export function detectRequirementConflicts(
  functional: FunctionalRequirement[],
  nonFunctional: NonFunctionalRequirement[] = [],
): RequirementConflict[] {
  const conflicts: RequirementConflict[] = [];

  // Duplicates by normalized title
  const byTitle = new Map<string, string[]>();
  for (const r of [...functional, ...nonFunctional]) {
    const key = normalize(r.title);
    const list = byTitle.get(key) ?? [];
    list.push(r.id);
    byTitle.set(key, list);
  }
  for (const [, ids] of byTitle) {
    if (ids.length < 2) continue;
    conflicts.push({
      id: `dup-${ids.join("-")}`,
      type: "duplicate",
      severity: "warning",
      requirementIds: ids,
      summary: `Duplicate titles across ${ids.join(", ")}`,
    });
  }

  // Missing dependencies
  const known = new Set([
    ...functional.map((r) => r.id),
    ...nonFunctional.map((r) => r.id),
  ]);
  for (const r of functional) {
    for (const dep of r.dependencies) {
      if (known.has(dep)) continue;
      conflicts.push({
        id: `missing-${r.id}-${dep}`,
        type: "missing_dependency",
        severity: "error",
        requirementIds: [r.id],
        summary: `${r.id} depends on missing requirement ${dep}`,
      });
    }
  }

  // Circular dependencies
  const graph = buildRequirementDependencyGraph(functional, nonFunctional);
  for (const cycle of graph.cycles) {
    const ids = [...new Set(cycle.filter((id) => known.has(id)))];
    if (ids.length < 2) continue;
    conflicts.push({
      id: `cycle-${ids.join("-")}`,
      type: "circular_dependency",
      severity: "error",
      requirementIds: ids,
      summary: `Circular dependency: ${cycle.join(" → ")}`,
    });
  }

  // Priority conflicts: lower-priority item depended on by P0 without itself being P0/P1
  const byId = new Map(functional.map((r) => [r.id, r]));
  for (const r of functional) {
    if (r.priority !== "P0") continue;
    for (const depId of r.dependencies) {
      const dep = byId.get(depId);
      if (!dep) continue;
      if (dep.priority === "P2" || dep.priority === "P3") {
        conflicts.push({
          id: `prio-${r.id}-${dep.id}`,
          type: "priority_conflict",
          severity: "warning",
          requirementIds: [r.id, dep.id],
          summary: `P0 ${r.id} depends on lower-priority ${dep.id} (${dep.priority})`,
        });
      }
    }
  }

  // Acceptance conflicts: contradictory keywords across criteria of same or linked reqs
  for (const r of functional) {
    const joined = r.acceptanceCriteria.join(" ").toLowerCase();
    if (
      /must be anonymous|without auth|no login/.test(joined) &&
      /must authenticate|requires login|authenticated/.test(joined)
    ) {
      conflicts.push({
        id: `ac-${r.id}`,
        type: "acceptance_conflict",
        severity: "warning",
        requirementIds: [r.id],
        summary: `${r.id} has contradictory authentication acceptance criteria`,
      });
    }
  }

  // Cross-req acceptance conflict: auth required vs guest-only on dependent pair
  for (const r of functional) {
    for (const depId of r.dependencies) {
      const dep = byId.get(depId);
      if (!dep) continue;
      const a = r.acceptanceCriteria.join(" ").toLowerCase();
      const b = dep.acceptanceCriteria.join(" ").toLowerCase();
      if (
        (/guest only|anonymous only/.test(a) && /authenticated only|must login/.test(b)) ||
        (/guest only|anonymous only/.test(b) && /authenticated only|must login/.test(a))
      ) {
        conflicts.push({
          id: `ac-cross-${r.id}-${dep.id}`,
          type: "acceptance_conflict",
          severity: "warning",
          requirementIds: [r.id, dep.id],
          summary: `${r.id} and ${dep.id} have conflicting guest vs authenticated acceptance language`,
        });
      }
    }
  }

  return conflicts;
}

function normalize(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
