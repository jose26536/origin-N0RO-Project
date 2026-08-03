import type {
  AiMemoryPack,
  CursorPackageInputs,
  CursorRulesPack,
  CursorSprint,
  IncrementalWorkspacePlan,
  SprintDependencyEdge,
  WorkspaceManifests,
} from "../types";

export function planIncrementalWorkspace(input: {
  sprints: CursorSprint[];
  previous: CursorPackageInputs["previous"];
  changedModuleIds?: string[];
}): IncrementalWorkspacePlan {
  if (!input.previous) {
    return {
      fullRebuild: true,
      regeneratedSprintIds: input.sprints.map((s) => s.id),
      skippedSprintIds: [],
      reason: "Initial Cursor workspace — generate all sprints",
    };
  }

  const prevById = new Map(
    input.previous.sprints.map((s) => [s.id, s.changeToken]),
  );
  const changedModules = new Set(input.changedModuleIds ?? []);

  const regenerated = input.sprints.filter((s) => {
    const prev = prevById.get(s.id);
    if (prev == null) return true;
    if (prev !== s.changeToken) return true;
    if (
      changedModules.size > 0 &&
      s.moduleIds.some((id) => changedModules.has(id))
    ) {
      return true;
    }
    return false;
  });

  // Also regenerate dependents of changed sprints
  const regenSet = new Set(regenerated.map((s) => s.id));
  for (const s of input.sprints) {
    if (s.dependsOn.some((d) => regenSet.has(d))) regenSet.add(s.id);
  }

  const regeneratedSprintIds = input.sprints
    .filter((s) => regenSet.has(s.id))
    .map((s) => s.id);
  const skippedSprintIds = input.sprints
    .map((s) => s.id)
    .filter((id) => !regenSet.has(id));

  if (regeneratedSprintIds.length === 0) {
    return {
      fullRebuild: false,
      regeneratedSprintIds: [],
      skippedSprintIds: input.sprints.map((s) => s.id),
      reason: "No sprint change tokens differ — context/deps/validation only",
    };
  }

  return {
    fullRebuild: regeneratedSprintIds.length === input.sprints.length,
    regeneratedSprintIds,
    skippedSprintIds,
    reason: `Incremental workspace: regenerate ${regeneratedSprintIds.length} sprint(s), skip ${skippedSprintIds.length}`,
  };
}

export function buildWorkspaceManifests(input: {
  inputs: CursorPackageInputs;
  sprints: CursorSprint[];
  dependencies: SprintDependencyEdge[];
  aiMemory: AiMemoryPack;
  cursorRules: CursorRulesPack;
  incremental: IncrementalWorkspacePlan;
  taskGraphMermaid: string;
}): WorkspaceManifests {
  const { inputs, sprints, dependencies, aiMemory, cursorRules, incremental } =
    input;
  const spec = inputs.projectSpecification.specification;

  return {
    workspace: {
      kind: "n0ro.cursor_workspace",
      startupName: inputs.startupName,
      projectSpecificationVersion: inputs.projectSpecification.version,
      sprintCount: sprints.length,
      incremental,
      oneMasterPrompt: true,
      noArchitectureDecisions: true,
      noImplementationInPackage: true,
    },
    modules: {
      modules: spec.modules.map((m) => ({
        id: m.id,
        name: m.name,
        layer: m.layer,
        dependencies: m.dependencies,
      })),
    },
    dependencies: {
      sprintEdges: dependencies,
      mermaid: input.taskGraphMermaid,
    },
    tasks: {
      tasks: sprints.flatMap((s) =>
        s.tasks.map((t) => ({
          ...t,
          sprintId: s.id,
        })),
      ),
    },
    validation: {
      global: ["npm install", "npm run lint", "npm run build", "npm test"],
      perSprint: sprints.map((s) => ({
        sprintId: s.id,
        pack: s.verification,
      })),
    },
    memory: {
      aiMemory,
      rules: cursorRules,
    },
    taskIndex: {
      sprints: sprints.map((s) => ({
        id: s.id,
        order: s.order,
        name: s.name,
        dependsOn: s.dependsOn,
        nextSprintId: s.nextSprintId,
        taskIds: s.tasks.map((t) => t.id),
        moduleIds: s.moduleIds,
      })),
    },
    checkpoints: {
      currentSprintId: sprints[0]?.id ?? null,
      resumable: true,
      resume: [
        "Read MASTER_PROMPT.md",
        "Read AI_MEMORY.md and CURSOR_CONTEXT.md",
        "Open current sprint file",
        "Continue remaining tasks only — do not restart finished sprints",
      ],
      perSprint: sprints.map((s) => ({
        sprintId: s.id,
        files: s.files,
        remainingTaskIds: s.tasks
          .filter((t) => t.status === "pending")
          .map((t) => t.id),
      })),
    },
  };
}
