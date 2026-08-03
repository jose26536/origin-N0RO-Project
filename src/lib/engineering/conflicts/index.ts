import { detectCircularDependencies } from "../graph";
import type {
  ArchitectDefinition,
  EngineeringConflict,
  EngineeringDecision,
} from "../types";

/**
 * Conflict engine — detection only. Never auto-resolves.
 */
export function detectConflicts(input: {
  registry: ArchitectDefinition[];
  decisions: EngineeringDecision[];
}): EngineeringConflict[] {
  const conflicts: EngineeringConflict[] = [];
  let i = 1;

  const push = (
    type: EngineeringConflict["type"],
    severity: EngineeringConflict["severity"],
    summary: string,
    architectIds: EngineeringConflict["architectIds"],
    decisionIds: string[],
  ) => {
    conflicts.push({
      id: `CNF-${String(i).padStart(3, "0")}`,
      type,
      severity,
      architectIds,
      decisionIds,
      summary,
    });
    i += 1;
  };

  // Missing dependency: decision exists for architect whose dependency has no decision slot
  const byArch = new Map(input.decisions.map((d) => [d.architect, d]));
  for (const arch of input.registry.filter((a) => a.enabled)) {
    const self = byArch.get(arch.id);
    if (!self) continue;
    for (const dep of arch.dependencies) {
      if (!input.registry.some((r) => r.id === dep && r.enabled)) continue;
      if (!byArch.has(dep)) {
        push(
          "missing_dependency",
          "error",
          `${arch.label} depends on ${dep}, but no decision slot exists for that architect`,
          [arch.id, dep],
          [self.id],
        );
      }
    }
  }

  // Duplicate decisions per architect (active statuses)
  const groups = new Map<string, EngineeringDecision[]>();
  for (const d of input.decisions) {
    if (d.status === "archived" || d.status === "superseded") continue;
    const list = groups.get(d.architect) ?? [];
    list.push(d);
    groups.set(d.architect, list);
  }
  for (const [architect, list] of groups) {
    if (list.length < 2) continue;
    push(
      "duplicate_decision",
      "error",
      `Multiple active decisions for architect ${architect}`,
      [architect as EngineeringConflict["architectIds"][number]],
      list.map((d) => d.id),
    );
  }

  // Circular dependency in registry
  for (const cycle of detectCircularDependencies(input.registry)) {
    push(
      "circular_dependency",
      "error",
      `Circular architect dependency: ${cycle.join(" → ")}`,
      cycle,
      [],
    );
  }

  // Review required: draft decisions whose dependencies are already approved
  for (const arch of input.registry.filter((a) => a.enabled)) {
    const self = byArch.get(arch.id);
    if (!self || self.status !== "draft") continue;
    const depsReady = arch.dependencies.every((dep) => {
      const d = byArch.get(dep);
      return d && (d.status === "approved" || d.status === "review");
    });
    if (arch.dependencies.length > 0 && depsReady) {
      push(
        "review_required",
        "warning",
        `${arch.label} should move to review — upstream dependencies are ready`,
        [arch.id],
        [self.id],
      );
    }
  }

  // Conflicting approvals: approved decision superseded by another approved without archive
  for (const d of input.decisions) {
    if (d.status !== "approved" || !d.supersedes) continue;
    const prior = input.decisions.find((x) => x.id === d.supersedes);
    if (prior && prior.status === "approved") {
      push(
        "conflicting_approvals",
        "error",
        `Decision ${d.id} and superseded ${prior.id} are both approved`,
        [d.architect],
        [d.id, prior.id],
      );
    }
  }

  return conflicts;
}
