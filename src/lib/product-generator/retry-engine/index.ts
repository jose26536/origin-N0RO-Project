import type { GeneratorNodeState } from "../types";

export type RetryPolicy = {
  maxAttempts: number;
  backoffMs: number;
};

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  backoffMs: 50,
};

export function canRetry(
  node: GeneratorNodeState,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): boolean {
  return node.status === "failed" && node.attempts < policy.maxAttempts;
}

export function markForRetry(node: GeneratorNodeState): GeneratorNodeState {
  return {
    ...node,
    status: "pending",
    error: null,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
  };
}

export function abortNode(node: GeneratorNodeState): GeneratorNodeState {
  return {
    ...node,
    status: "cancelled",
    finishedAt: new Date().toISOString(),
  };
}

export function rollbackNode(node: GeneratorNodeState): GeneratorNodeState {
  return {
    ...node,
    status: "pending",
    attempts: 0,
    artifactIds: [],
    cacheHit: false,
    error: null,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
  };
}

export function resumePending(
  nodes: GeneratorNodeState[],
): GeneratorNodeState[] {
  return nodes.map((n) =>
    n.status === "failed" || n.status === "cancelled"
      ? markForRetry({ ...n, attempts: Math.min(n.attempts, 1) })
      : n,
  );
}
