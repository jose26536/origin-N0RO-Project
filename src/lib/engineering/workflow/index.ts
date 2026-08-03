import type { DecisionStatus, WorkflowTransition } from "../types";

export const ALLOWED_TRANSITIONS: WorkflowTransition[] = [
  { from: "draft", to: "review" },
  { from: "review", to: "approved" },
  { from: "review", to: "draft" },
  { from: "approved", to: "superseded" },
  { from: "approved", to: "archived" },
  { from: "superseded", to: "archived" },
  { from: "draft", to: "archived" },
  { from: "review", to: "archived" },
];

export function canTransition(
  from: DecisionStatus,
  to: DecisionStatus,
  allowed: WorkflowTransition[] = ALLOWED_TRANSITIONS,
): boolean {
  if (from === to) return false;
  return allowed.some((t) => t.from === from && t.to === to);
}

export function assertTransition(
  from: DecisionStatus,
  to: DecisionStatus,
  allowed: WorkflowTransition[] = ALLOWED_TRANSITIONS,
): void {
  if (!canTransition(from, to, allowed)) {
    throw new Error(`Invalid workflow transition: ${from} → ${to}`);
  }
}

export function transitionStatus(
  from: DecisionStatus,
  to: DecisionStatus,
  allowed: WorkflowTransition[] = ALLOWED_TRANSITIONS,
): DecisionStatus {
  assertTransition(from, to, allowed);
  return to;
}
