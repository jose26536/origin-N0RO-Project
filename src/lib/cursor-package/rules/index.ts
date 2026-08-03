import type {
  CursorPackageInputs,
  CursorRulesPack,
  CursorSprint,
} from "../types";

/** Auto-generated Cursor rules — never invent files, respect Build Plan. */
export function buildCursorRules(input: {
  inputs: CursorPackageInputs;
  sprints: CursorSprint[];
}): CursorRulesPack {
  const current =
    input.sprints.find(
      (s) => s.id === input.inputs.previous?.recovery.currentSprintId,
    ) ?? input.sprints[0] ?? null;

  const authModules = input.inputs.projectSpecification.specification.modules
    .filter((m) => /auth/i.test(m.name))
    .map((m) => m.name);

  return {
    neverTouch: [
      ...authModules.map((n) => `Never touch ${n} unless current sprint owns it`),
      "Never touch N0RO protected engines",
    ],
    neverModify: [
      "Never modify Domain Model packages",
      "Never modify Engineering Brain decisions",
      "Never modify Project Specification",
      "Never regenerate upstream N0RO packages",
    ],
    onlyWorkInsideSprint: current?.id ?? null,
    runTestsBeforeFinishing: true,
    doNotInventFiles: true,
    respectBuildPlan: true,
    rules: [
      current
        ? `Only work inside ${current.id} (${current.name})`
        : "Only work inside the current sprint",
      "Run tests before finishing a sprint",
      "Do not invent files outside plannedPaths",
      "Respect Build Plan phase order",
      "Read AI_MEMORY.md and CURSOR_CONTEXT.md before starting",
      "Use Resume Engine state in CHECKPOINTS.json / RECOVERY.md after interruption",
    ],
  };
}

export function formatProjectRules(rules: CursorRulesPack): string {
  return [
    "# PROJECT_RULES",
    "",
    ...rules.neverTouch.map((r) => `- ${r}`),
    ...rules.neverModify.map((r) => `- ${r}`),
    ...rules.rules.map((r) => `- ${r}`),
    "",
    `- runTestsBeforeFinishing: ${rules.runTestsBeforeFinishing}`,
    `- doNotInventFiles: ${rules.doNotInventFiles}`,
    `- respectBuildPlan: ${rules.respectBuildPlan}`,
  ].join("\n");
}

export function formatArchitectureRules(
  summary: string,
  layers: Array<{ name: string; responsibilities: string[] }>,
): string {
  return [
    "# ARCHITECTURE_RULES",
    "",
    summary,
    "",
    ...layers.flatMap((l) => [
      `## ${l.name}`,
      ...l.responsibilities.map((r) => `- ${r}`),
      "",
    ]),
    "## Forbidden",
    "- Do not redesign architecture",
    "- Do not change layer ownership",
    "- Do not invent cross-layer imports",
  ].join("\n");
}

export function formatTestingRules(): string {
  return [
    "# TESTING_RULES",
    "",
    "- Run `npm test` before marking a sprint complete",
    "- Prefer tests grounded in sprint acceptance criteria",
    "- Do not delete existing tests to force green",
    "- Record known risks in the sprint verification pack",
  ].join("\n");
}

export function formatValidationRules(): string {
  return [
    "# VALIDATION_RULES",
    "",
    "- Every sprint must run: npm install, npm run lint, npm run build, npm test",
    "- Definition of Done must be checked before unlock next sprint",
    "- Sandbox PASS is required before GitHub handoff when Sandbox package exists",
    "- Do not invent modules to satisfy validation",
  ].join("\n");
}
