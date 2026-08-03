import type { SprintMonitorEntry, DependencyBlock } from "../types";

export function buildDependencyMonitor(
  sprints: SprintMonitorEntry[],
): DependencyBlock[] {
  return sprints
    .filter((s) => s.status === "blocked" || s.status === "waiting")
    .map((s) => {
      const upstream = s.blockedBy
        ? sprints.find((x) => x.id === s.blockedBy)
        : null;
      const chain = [
        `${s.id} blocked`,
        upstream ? `Waiting ${upstream.name}` : `Waiting ${s.blockedBy ?? "dependency"}`,
        upstream ? `${upstream.name} ${upstream.percent}%` : "Upstream unknown",
        upstream
          ? `ETA ${Math.max(1, Math.round((100 - upstream.percent) / 12))} minutes`
          : "ETA unknown",
      ];
      return {
        id: `DEP-${s.id}`,
        sprintId: s.id,
        sprintName: s.name,
        waitingOn: upstream?.name ?? s.blockedBy ?? "unknown",
        upstreamPercent: upstream?.percent ?? 0,
        etaMinutes: upstream
          ? Math.max(1, Math.round((100 - upstream.percent) / 12))
          : null,
        chain,
      };
    });
}
