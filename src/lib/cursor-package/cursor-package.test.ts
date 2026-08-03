import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveUseCases } from "@/lib/use-cases/derive";
import type { FunctionalRequirement } from "@/lib/requirements";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import { buildDomainModelPackage } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import { generateBackendPackage } from "@/lib/backend-package";
import { generateDatabasePackage } from "@/lib/database-package";
import { generateApiPackage } from "@/lib/api-package";
import { generateFrontendPackage } from "@/lib/frontend-package";
import { generateQaPackage } from "@/lib/qa-package";
import {
  assembleProjectSpecification,
  createProjectAssemblySession,
  type ProjectAssemblyPayload,
} from "@/lib/project-assembly";
import {
  generateCursorPackage,
  generateSprints,
  buildProgressMarkers,
  createCursorPackageSession,
  exportCursorPackageArtifacts,
} from "./index";

const sources = [
  {
    layer: "blueprint" as const,
    section: "technical",
    ref: "blueprint.technical",
  },
];

function fr(
  partial: Partial<FunctionalRequirement> &
    Pick<FunctionalRequirement, "id" | "title" | "description" | "priority">,
): FunctionalRequirement {
  return {
    businessValue: "High",
    complexity: "medium",
    complexityFactors: ["baseline"],
    risk: "low",
    riskFactors: ["baseline"],
    dependencies: [],
    actors: ["Authenticated user"],
    triggers: [`User opens ${partial.title}`],
    preconditions: ["User is permitted"],
    postconditions: [`${partial.title} completed`],
    acceptanceCriteria: ["Success path works", "Failure path is clear"],
    estimatedStoryPoints: 5,
    estimatedDevelopmentTime: "3–5 days",
    testabilityScore: {
      value: 70,
      factors: [{ label: "criteria", contribution: 30, note: "ok" }],
    },
    status: "proposed",
    sources,
    ...partial,
  };
}

function buildSpecSession(): ProjectAssemblyPayload {
  const functional = [
    fr({
      id: "FR-001",
      title: "Authenticate user",
      description: "Users must sign in with credentials securely.",
      priority: "P0",
    }),
    fr({
      id: "FR-002",
      title: "Manage projects",
      description: "Users create and update projects.",
      priority: "P0",
    }),
  ];
  const useCases = deriveUseCases(functional);
  const requirements = {
    id: "req-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    functional,
    nonFunctional: [],
    technical: [],
    security: [],
    compliance: [],
    integration: [],
    data: [],
    ux: [],
    performance: [],
    scalability: [],
    intelligence: null,
    history: [],
    comments: [],
  } as unknown as RequirementsPackagePayload;

  const ucPkg = {
    id: "uc-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    requirementsPackageId: requirements.id,
    requirementsPackageVersion: 1,
    useCases,
    systemFlows: [],
    journey: null,
    stateMachines: [],
    permissions: [],
    sequences: [],
    coverage: {
      coveredRequirementIds: functional.map((f) => f.id),
      uncoveredRequirementIds: [],
      coveragePercent: 100,
    },
    validation: [],
    history: [],
    comments: [],
  } as unknown as UseCasesPackagePayload;

  const domainModel = buildDomainModelPackage({
    id: "dm-1",
    projectId: "proj-1",
    version: 1,
    requirements,
    useCases: ucPkg,
    previous: null,
  });

  const engineeringSession = {
    id: "eng-1",
    version: 1,
    status: "approved",
    softwareArchitecture: {
      id: "sa-1",
      decision: ["Modular Monolith"],
      rationale: "Simple domain",
    },
    ctoReview: { id: "cto-1", status: "approved" },
  } as unknown as EngineeringSessionPayload;

  const buildPlan = {
    id: "bp-1",
    version: 1,
    status: "approved",
    phases: [
      {
        id: "PH-001",
        name: "Database",
        order: 1,
        packages: ["Database"],
        storyPoints: 8,
        complexity: "medium",
        durationDays: 5,
        risk: "low",
      },
      {
        id: "PH-002",
        name: "Backend",
        order: 2,
        packages: ["Backend"],
        storyPoints: 13,
        complexity: "high",
        durationDays: 8,
        risk: "medium",
      },
      {
        id: "PH-003",
        name: "API",
        order: 3,
        packages: ["API"],
        storyPoints: 8,
        complexity: "medium",
        durationDays: 5,
        risk: "low",
      },
      {
        id: "PH-004",
        name: "Frontend",
        order: 4,
        packages: ["Frontend"],
        storyPoints: 21,
        complexity: "high",
        durationDays: 10,
        risk: "medium",
      },
    ],
  } as unknown as BuildPlanPayload;

  const base = {
    projectId: "proj-1",
    startupName: "Acme",
    requirements,
    useCases: ucPkg,
    domainModel,
    engineeringSession,
    buildPlan,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
  };

  const backendPackage = {
    ...generateBackendPackage(base).package,
    id: "bps-1",
    version: 1,
    status: "completed" as const,
    exports: [],
    history: [],
    comments: [],
    createdAt: "t",
    updatedAt: "t",
    approvedAt: null,
    supersedes: null,
  };
  const databasePackage = {
    ...generateDatabasePackage({ ...base, backendPackage }).package,
    id: "dps-1",
    version: 1,
    status: "completed" as const,
    exports: [],
    history: [],
    comments: [],
    createdAt: "t",
    updatedAt: "t",
    approvedAt: null,
    supersedes: null,
  };
  const apiPackage = {
    ...generateApiPackage({ ...base, backendPackage, databasePackage }).package,
    id: "aps-1",
    version: 1,
    status: "completed" as const,
    exports: [],
    history: [],
    comments: [],
    createdAt: "t",
    updatedAt: "t",
    approvedAt: null,
    supersedes: null,
  };
  const frontendPackage = {
    ...generateFrontendPackage({
      ...base,
      backendPackage,
      databasePackage,
      apiPackage,
    }).package,
    id: "fps-1",
    version: 1,
    status: "completed" as const,
    exports: [],
    history: [],
    comments: [],
    createdAt: "t",
    updatedAt: "t",
    approvedAt: null,
    supersedes: null,
  };
  const qaPackage = {
    ...generateQaPackage({
      ...base,
      backendPackage,
      databasePackage,
      apiPackage,
      frontendPackage,
    }).package,
    id: "qps-1",
    version: 1,
    status: "completed" as const,
    exports: [],
    history: [],
    comments: [],
    createdAt: "t",
    updatedAt: "t",
    approvedAt: null,
    supersedes: null,
  };

  return createProjectAssemblySession({
    id: "pas-1",
    version: 1,
    inputs: {
      ...base,
      backendPackage,
      databasePackage,
      apiPackage,
      frontendPackage,
      qaPackage,
    },
  });
}

describe("cursor package generator", () => {
  it("splits project specification into deterministic sprints", () => {
    const specSession = buildSpecSession();
    const a = generateSprints({
      startupName: "Acme",
      specification: specSession.specification,
    });
    const b = generateSprints({
      startupName: "Acme",
      specification: specSession.specification,
    });
    assert.ok(a.sprints.length >= 2);
    assert.equal(a.sprints[0]!.id, "SPRINT_001");
    assert.deepEqual(
      a.sprints.map((s) => s.id),
      b.sprints.map((s) => s.id),
    );
    assert.ok(a.sprints.every((s) => s.validation.npmInstall === "npm install"));
    assert.ok(a.sprints.every((s) => s.validation.lint === "npm run lint"));
    assert.ok(a.sprints.every((s) => s.validation.tests === "npm test"));
    assert.ok(a.sprints.every((s) => s.validation.build === "npm run build"));
  });

  it("builds progress markers including 0 and 100", () => {
    const specSession = buildSpecSession();
    const { sprints } = generateSprints({
      startupName: "Acme",
      specification: specSession.specification,
    });
    const progress = buildProgressMarkers(sprints);
    assert.equal(progress[0]!.percent, 0);
    assert.ok(progress.some((p) => p.percent === 100));
  });

  it("generates full cursor workspace exclusively via UAG", () => {
    const specSession = buildSpecSession();
    assert.ok(assembleProjectSpecification);
    const result = generateCursorPackage({
      projectId: "proj-1",
      startupName: "Acme",
      projectSpecification: specSession,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
    });

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "cursor-package/README.md",
      "cursor-package/MASTER_PROMPT.md",
      "cursor-package/CURSOR_CONTEXT.md",
      "cursor-package/AI_MEMORY.md",
      "cursor-package/PROJECT_RULES.md",
      "cursor-package/ARCHITECTURE_RULES.md",
      "cursor-package/CODING_STANDARDS.md",
      "cursor-package/TESTING_RULES.md",
      "cursor-package/VALIDATION_RULES.md",
      "cursor-package/DEPENDENCIES.md",
      "cursor-package/PROGRESS.md",
      "cursor-package/RECOVERY.md",
      "cursor-package/TASK_INDEX.json",
      "cursor-package/CHECKPOINTS.json",
      "cursor-package/workspace.json",
      "cursor-package/modules.json",
      "cursor-package/dependencies.json",
      "cursor-package/tasks.json",
      "cursor-package/validation.json",
      "cursor-package/memory.json",
      "cursor-package/VERIFICATION/verification-checklist.md",
      "cursor-package/VERIFICATION/definition-of-done.md",
      "cursor-package/VERIFICATION/deployment-checklist.md",
      "cursor-package/VERIFICATION/rollback-checklist.md",
      "cursor-package/.cursor/rules/architecture/layers.md",
      "cursor-package/cursor-package.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    assert.ok(paths.some((p) => /^cursor-package\/SPRINT_\d+\.md$/.test(p)));
    assert.ok(
      paths.some((p) => p.startsWith("cursor-package/SPRINTS/SPRINT_")),
    );

    assert.ok(result.package.aiMemory.architectureRules.length > 0);
    assert.ok(result.package.cursorRules.doNotInventFiles);
    assert.ok(result.package.incremental.fullRebuild);
    assert.ok(result.package.taskGraphMermaid.includes("flowchart"));
    assert.ok(
      result.package.sprints.every(
        (s) =>
          s.objective &&
          s.verification.npmInstall === "npm install" &&
          s.contextPack.currentSprint.includes(s.id),
      ),
    );

    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.ok(/NEVER read Engineering Brain/i.test(blob));
    assert.equal(/from\s+["']react["']/.test(blob), false);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);
    assert.equal(/useState\s*\(/.test(blob), false);
  });

  it("supports incremental regen when module change tokens differ", () => {
    const specSession = buildSpecSession();
    const first = generateCursorPackage({
      projectId: "proj-1",
      startupName: "Acme",
      projectSpecification: specSession,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
    });
    const previous = {
      ...first.package,
      id: "cps-prev",
      version: 1,
      status: "completed" as const,
      exports: [],
      history: [],
      comments: [],
      createdAt: "t",
      updatedAt: "t",
      approvedAt: null,
      supersedes: null,
      sprints: first.package.sprints.map((s, i) =>
        i === first.package.sprints.length - 1
          ? { ...s, changeToken: `${s.changeToken}__stale` }
          : s,
      ),
    };
    const second = generateCursorPackage({
      projectId: "proj-1",
      startupName: "Acme",
      projectSpecification: specSession,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
      previous,
    });
    assert.equal(second.package.incremental.fullRebuild, false);
    assert.ok(second.package.incremental.regeneratedSprintIds.length >= 1);
    assert.ok(second.package.incremental.skippedSprintIds.length >= 1);
    assert.ok(second.package.incremental.reason.includes("Incremental"));
  });

  it("tolerates null soft inputs without inventing modules", () => {
    const specSession = buildSpecSession();
    const result = generateCursorPackage({
      projectId: "proj-1",
      startupName: "Acme",
      projectSpecification: specSession,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
      buildPlan: null,
      buildAgent: null,
      executionOs: null,
      sandbox: null,
      knowledgeGraph: null,
      claudePackage: null,
    });
    assert.ok(result.package.sprints.length >= 1);
    assert.ok(result.package.aiMemory.previousMistakes.length >= 1);
    const invented = result.package.sprints.flatMap((s) => s.moduleIds);
    for (const id of invented) {
      assert.ok(
        specSession.specification.modules.some((m) => m.id === id) ||
          id.length === 0,
      );
    }
  });

  it("creates versioned session and exports", () => {
    const specSession = buildSpecSession();
    const session = createCursorPackageSession({
      id: "cps-1",
      version: 1,
      inputs: {
        projectId: "proj-1",
        startupName: "Acme",
        projectSpecification: specSession,
        uagSessionId: "uag-1",
        uagSessionVersion: 1,
      },
    });
    assert.equal(session.version, 1);
    assert.equal(session.projectSpecificationVersion, 1);
    assert.ok(session.recovery.currentSprintId);
    assert.ok(session.recovery.lastSprintId);
    assert.ok(session.memoryFiles.length >= 4);
    assert.ok(session.manifests.workspace);
    assert.ok(session.history[0]?.note.includes("sprints"));

    const exported = exportCursorPackageArtifacts(session, "json");
    assert.ok(exported.filename);
    assert.ok(exported.artifactCount > 0);
  });
});
