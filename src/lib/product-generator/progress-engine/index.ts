import type {
  GeneratorId,
  GeneratorNodeState,
  ProgressSnapshot,
} from "../types";

export function computeProgress(input: {
  nodes: GeneratorNodeState[];
  criticalPath: GeneratorId[];
  avgDurationMs?: number;
}): ProgressSnapshot {
  const total = input.nodes.length || 1;
  const completed = input.nodes.filter((n) => n.status === "completed").length;
  const failed = input.nodes.filter((n) => n.status === "failed").length;
  const running = input.nodes.filter((n) => n.status === "running").length;
  const skipped = input.nodes.filter((n) => n.status === "skipped").length;
  const doneLike = completed + skipped;

  const generatorPercent = {} as Record<GeneratorId, number>;
  for (const n of input.nodes) {
    generatorPercent[n.generatorId] =
      n.status === "completed" || n.status === "skipped"
        ? 100
        : n.status === "running"
          ? 50
          : n.status === "failed"
            ? 0
            : 0;
  }

  const cpDone = input.criticalPath.filter((id) =>
    input.nodes.some(
      (n) =>
        n.generatorId === id &&
        (n.status === "completed" || n.status === "skipped"),
    ),
  ).length;
  const criticalPathPercent = Math.round(
    (cpDone / Math.max(1, input.criticalPath.length)) * 100,
  );

  const overallPercent = Math.round(
    ((doneLike + running * 0.5) / total) * 100,
  );
  const remaining = total - doneLike - failed;
  const avg = input.avgDurationMs ?? 25;
  return {
    overallPercent: Math.max(0, Math.min(100, overallPercent)),
    generatorPercent,
    phasePercent: overallPercent,
    criticalPathPercent,
    estimatedRemainingMs: Math.max(0, remaining) * avg,
    completedCount: completed,
    totalCount: total,
  };
}
