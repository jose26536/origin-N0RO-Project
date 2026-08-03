import type {
  EngineeringDecision,
  EngineeringSessionPayload,
  SessionDiff,
} from "../types";

export function diffSessions(
  previous: EngineeringSessionPayload | null,
  next: Pick<
    EngineeringSessionPayload,
    "version" | "decisions" | "registry" | "registryVersion"
  >,
): SessionDiff {
  const prevIds = new Set(previous?.decisions.map((d) => d.id) ?? []);
  const nextIds = new Set(next.decisions.map((d) => d.id));
  const addedDecisionIds = [...nextIds].filter((id) => !prevIds.has(id));
  const removedDecisionIds = [...prevIds].filter((id) => !nextIds.has(id));
  const changedDecisionIds: string[] = [];

  if (previous) {
    for (const d of next.decisions) {
      if (!prevIds.has(d.id)) continue;
      const prior = previous.decisions.find((p) => p.id === d.id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(d)) {
        changedDecisionIds.push(d.id);
      }
    }
  }

  const registryChanged =
    !previous ||
    previous.registryVersion !== next.registryVersion ||
    JSON.stringify(previous.registry) !== JSON.stringify(next.registry);

  return {
    fromVersion: previous?.version ?? null,
    toVersion: next.version,
    summary: previous
      ? `v${previous.version} → v${next.version}: +${addedDecisionIds.length} / −${removedDecisionIds.length} / ~${changedDecisionIds.length}${registryChanged ? " · registry changed" : ""}`
      : `Initial Engineering Session v${next.version}`,
    addedDecisionIds,
    removedDecisionIds,
    changedDecisionIds,
    registryChanged,
  };
}

export function restoreDecisionSnapshot(
  decisions: EngineeringDecision[],
  archived: EngineeringDecision,
): EngineeringDecision[] {
  const now = new Date().toISOString();
  const next: EngineeringDecision[] = decisions.map((d) => {
    if (d.architect !== archived.architect) return d;
    if (d.status === "archived" || d.status === "superseded") return d;
    return {
      ...d,
      status: "superseded" as const,
      updatedAt: now,
    };
  });
  next.push({
    ...archived,
    id: crypto.randomUUID(),
    status: "draft",
    supersedes: archived.id,
    version: archived.version + 1,
    createdAt: now,
    updatedAt: now,
    approvedAt: null,
  });
  return next;
}
