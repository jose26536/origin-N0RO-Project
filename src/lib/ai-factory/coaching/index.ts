import type { AiFactoryInputs, CoachingHint, WorkspaceState } from "../types";

/** Knowledge Graph actively coaches the live workspace. */
export function buildCoaching(input: {
  inputs: AiFactoryInputs;
  state: WorkspaceState;
}): CoachingHint[] {
  const hints: CoachingHint[] = [];

  for (const h of input.inputs.knowledgeGraph?.snapshot.experienceHints.slice(
    0,
    8,
  ) ?? []) {
    hints.push({
      id: h.id,
      severity: h.severity === "high" ? "critical" : "warn",
      title: "Similar project failed here",
      detail: h.pastFailure,
      action: h.prevention || "Reuse proven patterns; avoid duplicate services",
      source: "knowledge_graph",
    });
  }

  for (const i of input.inputs.knowledgeGraph?.snapshot.insights.slice(0, 6) ??
    []) {
    hints.push({
      id: i.id,
      severity: i.kind === "risk" ? "warn" : "info",
      title: i.title,
      detail: i.detail,
      action:
        i.kind === "reuse"
          ? "Reuse Repository Pattern"
          : i.kind === "duplicate"
            ? "Avoid Service duplication"
            : "Follow Knowledge Graph guidance",
      source: "knowledge_graph",
    });
  }

  for (const f of input.inputs.sandbox?.snapshot.feedback.slice(0, 5) ?? []) {
    hints.push({
      id: f.id,
      severity: "warn",
      title: `Sandbox → ${f.to}`,
      detail: f.issue,
      action: f.requiredFix,
      source: "sandbox",
    });
  }

  if (hints.length === 0) {
    hints.push({
      id: "coach-default-1",
      severity: "info",
      title: "Stay inside approved workspace",
      detail: `Current sprint ${input.state.currentSprintId ?? "n/a"} — do not invent modules`,
      action: "Follow Cursor Package sprint files and PROJECT_RULES",
      source: "runtime",
    });
    hints.push({
      id: "coach-default-2",
      severity: "warn",
      title: "Avoid Service duplication",
      detail: "Prior factories often duplicated domain services across layers",
      action: "Reuse Repository Pattern from Knowledge Graph when available",
      source: "runtime",
    });
  }

  return hints.slice(0, 20);
}
