import type {
  AiDiffFinding,
  SandboxInputs,
  SuiteResult,
} from "../types";
import { check, suite } from "../build";

/** Compare previous vs current sprint — reject unrelated module edits. */
export function verifyAiDiff(input: SandboxInputs): {
  suite: SuiteResult;
  findings: AiDiffFinding[];
} {
  const findings: AiDiffFinding[] = [];
  const current = input.projectSpecification.specification.modules;
  const prev = input.previousSandbox?.snapshot.moduleFingerprint ?? null;

  const currentSprint = input.cursorPackage?.sprints.find(
    (s) => s.id === input.cursorPackage?.recovery.currentSprintId,
  );
  const focusModules = new Set(
    currentSprint?.moduleIds?.length
      ? currentSprint.moduleIds
      : current.map((m) => m.id),
  );

  if (prev && prev.length > 0) {
    const prevById = new Map(prev.map((p) => [p.id, p]));
    for (const m of current) {
      const before = prevById.get(m.id);
      if (!before) {
        if (!focusModules.has(m.id)) {
          findings.push({
            id: `diff-new-${m.id}`,
            pathOrModule: m.name,
            severity: "medium",
            unrelated: true,
            detail: `New module outside current sprint focus (${currentSprint?.name ?? "sprint"})`,
          });
        }
        continue;
      }
      const changed =
        before.purpose !== m.purpose ||
        before.dependencies.join() !== m.dependencies.join();
      if (changed && !focusModules.has(m.id)) {
        findings.push({
          id: `diff-edit-${m.id}`,
          pathOrModule: m.name,
          severity: "high",
          unrelated: true,
          detail: "AI accidentally modified unrelated module vs sprint focus",
        });
      }
    }
  }

  const unrelated = findings.filter((f) => f.unrelated);
  const checks = [
    check(
      "diff-unrelated",
      "AI Diff",
      "No unrelated module modifications",
      unrelated.length === 0,
      unrelated.length === 0
        ? prev?.length
          ? "Diff clean vs previous sandbox fingerprint / sprint focus"
          : "No previous fingerprint — baseline recorded"
        : `${unrelated.length} unrelated change(s) — reject sprint`,
      "sandbox.aiDiff",
    ),
    check(
      "diff-baseline",
      "AI Diff",
      "Sprint baseline captured",
      true,
      `${current.length} modules in current specification`,
      "spec.modules",
    ),
  ];

  return {
    suite: suite("ai-diff", "AI Diff Verification", checks),
    findings,
  };
}
