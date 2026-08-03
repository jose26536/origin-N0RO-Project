import { detectCircularDependencies } from "../graph";
import { findDuplicateArchitectIds } from "../registry";
import type {
  EngineeringSessionPayload,
  ValidationIssue,
} from "../types";
import { canTransition } from "../workflow";

export function validateEngineeringSession(
  session: EngineeringSessionPayload,
  opts?: { domainModelApproved?: boolean },
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!session.domainModelPackageId) {
    issues.push({
      id: "val-missing-dm",
      type: "missing_domain_model",
      severity: "error",
      summary: "Session has no Domain Model Package reference",
      refs: [session.id],
    });
  } else if (opts && opts.domainModelApproved === false) {
    issues.push({
      id: "val-dm-not-approved",
      type: "missing_domain_model",
      severity: "error",
      summary: "Engineering Session requires an approved Domain Model Package",
      refs: [session.domainModelPackageId],
    });
  }

  const dups = findDuplicateArchitectIds(session.registry);
  for (const id of dups) {
    issues.push({
      id: `val-dup-${id}`,
      type: "duplicate_architect",
      severity: "error",
      summary: `Duplicate architect registration: ${id}`,
      refs: [id],
    });
  }

  for (const cycle of detectCircularDependencies(session.registry)) {
    issues.push({
      id: `val-cycle-${cycle.join("-")}`,
      type: "circular_dependency",
      severity: "error",
      summary: `Circular dependency: ${cycle.join(" → ")}`,
      refs: cycle,
    });
  }

  for (const d of session.decisions) {
    if (d.sessionId !== session.id) {
      issues.push({
        id: `val-orphan-dec-${d.id}`,
        type: "orphan_decision",
        severity: "error",
        summary: `Decision ${d.id} sessionId does not match session`,
        refs: [d.id, d.sessionId],
      });
    }
  }

  // Invalid stored transitions are checked against workflow matrix when status is non-draft without path
  for (const d of session.decisions) {
    if (d.status === "draft") continue;
    const reachable =
      canTransition("draft", d.status) ||
      canTransition("review", d.status) ||
      canTransition("approved", d.status) ||
      canTransition("superseded", d.status) ||
      d.status === "review" ||
      d.status === "approved" ||
      d.status === "superseded" ||
      d.status === "archived";
    if (!reachable) {
      issues.push({
        id: `val-wf-${d.id}`,
        type: "invalid_workflow_transition",
        severity: "error",
        summary: `Decision ${d.id} has unreachable status ${d.status}`,
        refs: [d.id],
      });
    }
  }

  return issues;
}

export function validateTransitionAttempt(
  from: EngineeringSessionPayload["status"],
  to: EngineeringSessionPayload["status"],
): ValidationIssue | null {
  if (canTransition(from, to)) return null;
  return {
    id: `val-transition-${from}-${to}`,
    type: "invalid_workflow_transition",
    severity: "error",
    summary: `Invalid workflow transition: ${from} → ${to}`,
    refs: [from, to],
  };
}
