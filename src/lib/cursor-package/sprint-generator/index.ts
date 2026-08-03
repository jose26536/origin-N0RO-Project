import type {
  AssembledModule,
  ProjectSpecification,
} from "@/lib/project-assembly";
import type {
  CursorEpic,
  CursorMilestone,
  CursorSprint,
  CursorTask,
} from "../types";

type Layer =
  | "foundation"
  | "database"
  | "backend"
  | "api"
  | "frontend"
  | "qa"
  | "docs";

/**
 * Deterministic Project → Milestones → Epics → Sprints → Tasks → Paths → Acceptance.
 * Grounded only in Project Specification (roadmap + modules + folder structure).
 */
export function generateSprints(input: {
  startupName: string;
  specification: ProjectSpecification;
}): {
  milestones: CursorMilestone[];
  epics: CursorEpic[];
  sprints: CursorSprint[];
} {
  const { specification } = input;
  const phases = [...specification.roadmap].sort((a, b) => a.order - b.order);
  const modules = [...specification.modules].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  const milestones: CursorMilestone[] = [];
  const epics: CursorEpic[] = [];
  const sprints: CursorSprint[] = [];

  // Foundation sprint always first
  const foundationMilestone: CursorMilestone = {
    id: "MS-000",
    order: 0,
    name: "Foundation",
    phaseId: null,
    sprintIds: [],
  };
  milestones.push(foundationMilestone);

  const foundationEpic: CursorEpic = {
    id: "EPIC-000",
    name: "Workspace Foundation",
    milestoneId: foundationMilestone.id,
    moduleIds: [],
    sprintIds: [],
  };
  epics.push(foundationEpic);

  const foundationSprint = buildSprint({
    order: 1,
    name: "Foundation — Project Skeleton",
    focus: "Establish architecture folder placeholders and shared boundaries",
    milestone: foundationMilestone,
    epic: foundationEpic,
    layer: "foundation",
    moduleIds: [],
    tasks: foundationTasks(specification),
    dependsOn: [],
  });
  sprints.push(foundationSprint);
  foundationMilestone.sprintIds.push(foundationSprint.id);
  foundationEpic.sprintIds.push(foundationSprint.id);

  // Map roadmap packages → layers
  for (const phase of phases) {
    const layer = packageToLayer(phase.packages);
    const milestone: CursorMilestone = {
      id: `MS-${String(phase.order).padStart(3, "0")}`,
      order: phase.order,
      name: phase.phaseName,
      phaseId: phase.phaseId,
      sprintIds: [],
    };
    milestones.push(milestone);

    const layerModules =
      layer === "docs"
        ? []
        : modules.filter((m) => m.layer === layer);

    const groups = groupByContext(layerModules);

    if (groups.length === 0) {
      const epic: CursorEpic = {
        id: `EPIC-${milestone.id}-EMPTY`,
        name: `${phase.phaseName} (scoped)`,
        milestoneId: milestone.id,
        moduleIds: [],
        sprintIds: [],
      };
      epics.push(epic);
      const sprint = buildSprint({
        order: sprints.length + 1,
        name: `${phase.phaseName} — Scope Confirmation`,
        focus: `Confirm ${phase.phaseName} scope from Project Specification packages: ${phase.packages.join(", ") || "none"}`,
        milestone,
        epic,
        layer,
        moduleIds: [],
        tasks: [
          makeTask(
            `T-SCOPE-${phase.phaseId}`,
            `Confirm ${phase.phaseName} boundaries`,
            `No modules mapped for packages ${phase.packages.join(", ") || "(empty)"} — document gap without inventing modules.`,
            [
              `project/docs/milestones/${slug(phase.phaseName)}.md`,
            ],
            [
              "Scope note exists under project/docs",
              "No invented modules added",
              "npm install, lint, tests, and build still pass",
            ],
          ),
        ],
        dependsOn: [sprints[sprints.length - 1]!.id],
      });
      sprints.push(sprint);
      milestone.sprintIds.push(sprint.id);
      epic.sprintIds.push(sprint.id);
      continue;
    }

    for (const group of groups) {
      const epic: CursorEpic = {
        id: `EPIC-${milestone.id}-${slug(group.key).toUpperCase().slice(0, 24)}`,
        name: group.label,
        milestoneId: milestone.id,
        moduleIds: group.modules.map((m) => m.id),
        sprintIds: [],
      };
      epics.push(epic);

      const sprint = buildSprint({
        order: sprints.length + 1,
        name: `${phase.phaseName} — ${group.label}`,
        focus: group.modules.map((m) => m.purpose).join("; ").slice(0, 280),
        milestone,
        epic,
        layer,
        moduleIds: group.modules.map((m) => m.id),
        tasks: group.modules.flatMap((m) => moduleTasks(m, layer)),
        dependsOn: [sprints[sprints.length - 1]!.id],
      });
      sprints.push(sprint);
      milestone.sprintIds.push(sprint.id);
      epic.sprintIds.push(sprint.id);
    }
  }

  // Wire nextSprintId / blocks
  for (let i = 0; i < sprints.length; i++) {
    const sprint = sprints[i]!;
    const next = sprints[i + 1] ?? null;
    sprint.nextSprintId = next?.id ?? null;
    sprint.blocks = next ? [next.id] : [];
    sprint.produces = [
      `Deliverable for ${sprint.name}`,
      ...sprint.moduleIds.map((id) => `Module ${id} architecture complete`),
    ];
  }

  return { milestones, epics, sprints };
}

function packageToLayer(
  packages: string[],
): Layer {
  const joined = packages.map((p) => p.toLowerCase()).join(" ");
  if (joined.includes("database") || joined.includes("infra")) return "database";
  if (joined.includes("backend") || joined.includes("auth")) return "backend";
  if (joined.includes("api")) return "api";
  if (joined.includes("frontend")) return "frontend";
  if (joined.includes("test") || joined.includes("qa")) return "qa";
  if (joined.includes("doc") || joined.includes("deploy")) return "docs";
  return "backend";
}

function groupByContext(modules: AssembledModule[]): Array<{
  key: string;
  label: string;
  modules: AssembledModule[];
}> {
  const map = new Map<string, AssembledModule[]>();
  for (const m of modules) {
    const key = m.ownerContextId ?? `module:${m.id}`;
    const list = map.get(key) ?? [];
    list.push(m);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, mods]) => ({
      key,
      label: mods[0]!.ownerContextId
        ? mods[0]!.name.includes("Data Context")
          ? mods[0]!.name
          : `${mods[0]!.name.split(" ")[0] ?? mods[0]!.name} Context`
        : mods[0]!.name,
      modules: mods.sort((a, b) => a.id.localeCompare(b.id)),
    }));
}

function foundationTasks(spec: ProjectSpecification): CursorTask[] {
  return [
    makeTask(
      "T-FOUND-001",
      "Materialize architecture folder tree",
      "Create only the architecture folders declared in the Project Specification.",
      spec.folderStructure.map((n) => n.path),
      [
        "Every Project Specification folder path exists",
        "No application source files invented",
        "npm install succeeds",
        "lint, tests, and build succeed",
      ],
    ),
    makeTask(
      "T-FOUND-002",
      "Document architecture boundaries",
      "Capture layer responsibilities from the assembled architecture.",
      ["project/docs/architecture-boundaries.md"],
      [
        "Layer responsibilities match Project Specification",
        "Dependencies Backend → Database → API → Frontend → QA are documented",
      ],
    ),
  ];
}

function moduleTasks(mod: AssembledModule, layer: Layer): CursorTask[] {
  const base = layerFolder(layer);
  const modSlug = slug(mod.name);
  return [
    makeTask(
      `T-${mod.id}-01`,
      `Plan ${mod.name}`,
      mod.purpose,
      [
        `${base}${modSlug}/README.md`,
        `${base}${modSlug}/boundaries.md`,
      ],
      [
        `${mod.name} boundaries documented`,
        "No implementation code added",
        "Dependencies from Project Specification respected",
      ],
    ),
    makeTask(
      `T-${mod.id}-02`,
      `Implement ${mod.name} (Cursor execution)`,
      `Execute implementation for ${mod.name} only after planning artifacts exist. Stay within ${base}${modSlug}/.`,
      [
        `${base}${modSlug}/`,
      ],
      [
        `Acceptance for ${mod.name} satisfied`,
        "Protected modules untouched",
        "npm install, lint, tests, build pass",
      ],
    ),
  ];
}

function layerFolder(layer: Layer): string {
  switch (layer) {
    case "database":
      return "project/database/";
    case "backend":
      return "project/backend/";
    case "api":
      return "project/backend/api/";
    case "frontend":
      return "project/frontend/";
    case "qa":
      return "project/tests/";
    case "docs":
      return "project/docs/";
    default:
      return "project/shared/";
  }
}

function buildSprint(input: {
  order: number;
  name: string;
  focus: string;
  milestone: CursorMilestone;
  epic: CursorEpic;
  layer: Layer;
  moduleIds: string[];
  tasks: CursorTask[];
  dependsOn: string[];
}): CursorSprint {
  const id = `SPRINT_${String(input.order).padStart(3, "0")}`;
  const files = [...new Set(input.tasks.flatMap((t) => t.plannedPaths))];
  const acceptance = [
    ...new Set(input.tasks.flatMap((t) => t.acceptanceCriteria)),
  ];
  const verification = {
    npmInstall: "npm install",
    lint: "npm run lint",
    build: "npm run build",
    test: "npm test",
    expectedOutput: [
      "lint exits 0",
      "tests exit 0",
      "build succeeds",
      "sprint acceptance criteria checked",
    ],
    knownRisks: [
      "Scope creep outside sprint modules",
      "Touching protected N0RO engines",
    ],
    definitionOfDone: [
      ...acceptance.slice(0, 8),
      "Verification pack commands pass",
      "Recovery state updated",
    ],
  };
  return {
    id,
    order: input.order,
    name: input.name,
    focus: input.focus,
    objective: input.focus,
    context: `Execute ${input.name} only. Stay within assigned modules and planned paths.`,
    milestoneId: input.milestone.id,
    milestoneName: input.milestone.name,
    epicId: input.epic.id,
    epicName: input.epic.name,
    layer: input.layer,
    moduleIds: input.moduleIds,
    affectedModules: [...input.moduleIds],
    dependsOn: input.dependsOn,
    produces: [],
    blocks: [],
    nextSprintId: null,
    tasks: input.tasks,
    files,
    acceptance,
    verification,
    contextPack: {
      alreadyFinished: [],
      currentSprint: id,
      blockedTasks: [],
      futureTasks: [],
      dependencies: [...input.dependsOn],
      filesAlreadyCreated: [],
      filesStillMissing: files,
      validationChecklist: [
        verification.npmInstall,
        verification.lint,
        verification.build,
        verification.test,
      ],
    },
    validation: {
      npmInstall: verification.npmInstall,
      lint: verification.lint,
      tests: verification.test,
      build: verification.build,
    },
    reviewChecklist: {
      beforeMerge: [
        "All sprint tasks marked complete or explicitly deferred",
        "lint clean for touched paths",
        "tests pass",
        "build succeeds",
        "No protected modules modified",
      ],
      afterMerge: [
        "Progress tracker updated",
        "Recovery state reflects completed tasks",
        "Next sprint dependencies still valid",
      ],
      regression: [
        "Prior sprint smoke paths still green",
        "No broken references introduced",
      ],
      performance: [
        "No obvious N+1 or unbounded list work introduced in this sprint scope",
      ],
      security: [
        "Authz boundaries from Project Specification respected",
        "No secrets committed",
      ],
      documentation: [
        "Sprint README / boundaries updated if architecture changed",
        "Acceptance criteria checked off",
      ],
    },
    changeToken: `tok_${id}_${input.moduleIds.join("|")}_${files.length}`,
  };
}

function makeTask(
  id: string,
  title: string,
  description: string,
  plannedPaths: string[],
  acceptanceCriteria: string[],
): CursorTask {
  return {
    id,
    title,
    description,
    plannedPaths,
    acceptanceCriteria,
    status: "pending",
  };
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item"
  );
}
