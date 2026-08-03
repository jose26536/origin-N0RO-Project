import type {
  SandboxFeedback,
  SandboxInputs,
  SuiteResult,
} from "../types";

/** Sandbox → worker feedback loop — no human required. */
export function buildSandboxFeedback(input: {
  suites: SuiteResult[];
  inputs: SandboxInputs;
}): SandboxFeedback[] {
  const feedback: SandboxFeedback[] = [];
  const now = new Date().toISOString();

  for (const suite of input.suites) {
    for (const c of suite.checks.filter((x) => x.result === "FAIL")) {
      const to =
        /repository|module|backend|architecture|coverage|diff/i.test(c.name + c.detail)
          ? ("cursor" as const)
          : /security|jwt|owasp|review/i.test(c.name + c.detail)
            ? ("claude" as const)
            : /test|qa|coverage/i.test(c.name + c.detail)
              ? ("qa" as const)
              : ("supervisor" as const);

      let requiredFix = `Resolve: ${c.name}`;
      if (/repository/i.test(c.detail + c.name)) {
        requiredFix = "Add Repository abstraction / persistence boundary";
      } else if (/circular/i.test(c.detail)) {
        requiredFix = "Break circular module dependencies";
      } else if (/unrelated/i.test(c.detail)) {
        requiredFix = "Revert unrelated module edits; keep sprint focus only";
      } else if (/Software Architect|SA decision|Microservices/i.test(c.detail)) {
        requiredFix =
          "Align Backend package with approved Software Architect decision";
      }

      feedback.push({
        id: crypto.randomUUID(),
        from: "sandbox",
        to,
        issue: `${suite.name}: ${c.name} — ${c.detail}`,
        requiredFix,
        autoLoop: true,
        at: now,
      });
    }
  }

  // Knowledge graph experience → proactive feedback
  for (const h of input.inputs.knowledgeGraph?.snapshot.experienceHints.slice(0, 3) ?? []) {
    if (/repository/i.test(h.pastFailure + (h.prevention ?? ""))) {
      feedback.push({
        id: crypto.randomUUID(),
        from: "sandbox",
        to: "cursor",
        issue: `Prevent: ${h.pastFailure}`,
        requiredFix: h.prevention ?? "Ensure Repository abstraction exists",
        autoLoop: true,
        at: now,
      });
    }
  }

  return feedback;
}
