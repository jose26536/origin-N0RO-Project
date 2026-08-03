import type {
  CursorPackageInputs,
  CursorSprint,
  SprintContextPack,
} from "../types";

/** Enrich each sprint with full Cursor context so it never loses place. */
export function enrichSprintContexts(
  sprints: CursorSprint[],
): CursorSprint[] {
  return sprints.map((sprint, index) => {
    const finished = sprints.slice(0, index);
    const future = sprints.slice(index + 1);
    const contextPack: SprintContextPack = {
      alreadyFinished: finished.map((s) => `${s.id}: ${s.name}`),
      currentSprint: `${sprint.id}: ${sprint.name}`,
      blockedTasks: sprint.tasks
        .filter((t) => t.status === "pending" && sprint.dependsOn.length > 0)
        .map((t) => t.id),
      futureTasks: future.flatMap((s) =>
        s.tasks.slice(0, 3).map((t) => `${s.id}/${t.id}: ${t.title}`),
      ),
      dependencies: [...sprint.dependsOn],
      filesAlreadyCreated: finished.flatMap((s) => s.files).slice(0, 40),
      filesStillMissing: sprint.files,
      validationChecklist: [
        sprint.verification.npmInstall,
        sprint.verification.lint,
        sprint.verification.build,
        sprint.verification.test,
        ...sprint.verification.definitionOfDone.slice(0, 5),
      ],
    };
    return {
      ...sprint,
      contextPack,
      objective: sprint.objective || sprint.focus,
      context:
        sprint.context ||
        [
          `Current: ${sprint.name}`,
          `Finished: ${finished.length} sprints`,
          `Unlocks: ${sprint.nextSprintId ?? "end"}`,
        ].join(" · "),
    };
  });
}

export function formatSprintMarkdown(sprint: CursorSprint): string {
  const c = sprint.contextPack;
  return [
    `# ${sprint.id} — ${sprint.name}`,
    "",
    "## Objective",
    sprint.objective,
    "",
    "## Context",
    sprint.context,
    "",
    "### Already finished",
    ...(c.alreadyFinished.length
      ? c.alreadyFinished.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "### Current sprint",
    `- ${c.currentSprint}`,
    "",
    "### Blocked tasks",
    ...(c.blockedTasks.length
      ? c.blockedTasks.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "### Future tasks",
    ...(c.futureTasks.slice(0, 12).map((x) => `- ${x}`)),
    "",
    "### Dependencies",
    ...(c.dependencies.length
      ? c.dependencies.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "### Files already created",
    ...(c.filesAlreadyCreated.length
      ? c.filesAlreadyCreated.map((x) => `- ${x}`)
      : ["- (none yet)"]),
    "",
    "### Files still missing",
    ...c.filesStillMissing.map((x) => `- ${x}`),
    "",
    "## Affected modules",
    ...sprint.affectedModules.map((m) => `- ${m}`),
    "",
    "## Files",
    ...sprint.files.map((f) => `- ${f}`),
    "",
    "## Tasks",
    ...sprint.tasks.flatMap((t) => [
      `### ${t.id} — ${t.title}`,
      t.description,
      ...t.plannedPaths.map((p) => `- path: ${p}`),
      ...t.acceptanceCriteria.map((a) => `- acceptance: ${a}`),
      "",
    ]),
    "## Acceptance",
    ...sprint.acceptance.map((a) => `- ${a}`),
    "",
    "## Verification Pack",
    `- ${sprint.verification.npmInstall}`,
    `- ${sprint.verification.lint}`,
    `- ${sprint.verification.build}`,
    `- ${sprint.verification.test}`,
    "",
    "### Expected output",
    ...sprint.verification.expectedOutput.map((x) => `- ${x}`),
    "",
    "### Known risks",
    ...sprint.verification.knownRisks.map((x) => `- ${x}`),
    "",
    "### Definition of Done",
    ...sprint.verification.definitionOfDone.map((x) => `- ${x}`),
    "",
    "## Validation checklist",
    ...c.validationChecklist.map((x) => `- [ ] ${x}`),
  ].join("\n");
}

export function buildTaskGraphMermaid(sprints: CursorSprint[]): string {
  const lines = ["flowchart TB"];
  for (const s of sprints) {
    lines.push(`  ${safe(s.id)}["${esc(s.name)}"]`);
  }
  for (const s of sprints) {
    for (const dep of s.dependsOn) {
      lines.push(`  ${safe(dep)} --> ${safe(s.id)}`);
    }
    if (s.nextSprintId) {
      lines.push(`  ${safe(s.id)} --> ${safe(s.nextSprintId)}`);
    }
  }
  return lines.join("\n");
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function esc(s: string): string {
  return s.replace(/"/g, "'");
}

export function attachContextFromInputs(
  _input: CursorPackageInputs,
  sprints: CursorSprint[],
): CursorSprint[] {
  return enrichSprintContexts(sprints);
}
