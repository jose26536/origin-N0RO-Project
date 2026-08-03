import type { ArbitrationRecord, EngineeringConflict } from "../types";

/**
 * CTO arbitration infrastructure — records conflicts for later resolution.
 * Does NOT resolve anything in this sprint.
 */
export function openArbitrationsFromConflicts(
  conflicts: EngineeringConflict[],
  existing: ArbitrationRecord[],
): ArbitrationRecord[] {
  const createdAt = new Date().toISOString();
  const next = [...existing];
  let i = existing.length + 1;

  for (const c of conflicts.filter(
    (x) =>
      x.type === "conflicting_approvals" ||
      x.type === "duplicate_decision" ||
      x.severity === "error",
  )) {
    const decisionA = c.decisionIds[0] ?? `pending-${c.id}`;
    const decisionB = c.decisionIds[1] ?? c.decisionIds[0] ?? `pending-${c.id}-b`;
    const already = next.some(
      (a) =>
        a.status === "open" &&
        ((a.decisionA === decisionA && a.decisionB === decisionB) ||
          (a.decisionA === decisionB && a.decisionB === decisionA)),
    );
    if (already) continue;
    next.push({
      id: `ARB-${String(i).padStart(3, "0")}`,
      decisionA,
      decisionB,
      reason: c.summary,
      status: "open",
      resolvedAt: null,
      createdAt,
    });
    i += 1;
  }

  return next;
}
