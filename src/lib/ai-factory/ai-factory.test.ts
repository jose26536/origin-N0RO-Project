import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveUseCases } from "@/lib/use-cases/derive";
import type {
  FunctionalRequirement,
  RequirementsPackagePayload,
} from "@/lib/requirements";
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
  createProjectAssemblySession,
  type ProjectAssemblyPayload,
} from "@/lib/project-assembly";
import {
  createCursorPackageSession,
  type CursorPackagePayload,
} from "@/lib/cursor-package";
import {
  assembleAiFactory,
  createAiFactorySession,
  exportAiFactoryArtifacts,
  generateAiFactory,
  runLiveValidation,
} from "./index";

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
    actors: ["User"],
    triggers: ["open"],
    preconditions: ["ok"],
    postconditions: ["done"],
    acceptanceCriteria: ["ok"],
    estimatedStoryPoints: 5,
    estimatedDevelopmentTime: "3d",
    testabilityScore: {
      value: 70,
      factors: [{ label: "c", contribution: 30, note: "ok" }],
    },
    status: "proposed",
    sources: [
      { layer: "blueprint", section: "technical", ref: "blueprint.technical" },
    ],
    ...partial,
  };
}

function buildFixtures(): {
  spec: ProjectAssemblyPayload;
  cursorPackage: CursorPackagePayload;
} {
  const functional = [
    fr({
      id: "FR-001",
      title: "Authenticate user",
      description: "Auth",
      priority: "P0",
    }),
    fr({
      id: "FR-002",
      title: "Manage projects",
      description: "Projects",
      priority: "P0",
    }),
  ];
  const useCases = deriveUseCases(functional);
  const requirements = {
    id: "req-1",
    projectId: "p1",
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
    projectId: "p1",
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
    projectId: "p1",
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
      rationale: "Simple",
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
    ],
  } as unknown as BuildPlanPayload;

  const base = {
    projectId: "p1",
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

  const spec = createProjectAssemblySession({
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

  const cursorPackage = createCursorPackageSession({
    id: "cps-1",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: spec,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
    },
  });

  return { spec, cursorPackage };
}

describe("ai factory runtime", () => {
  it("launches executable multi-agent workspace from Cursor Package", () => {
    const { spec, cursorPackage } = buildFixtures();
    const result = generateAiFactory({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: spec,
      cursorPackage,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
      previous: null,
    });

    const s = result.package.snapshot;
    assert.equal(s.launched, true);
    assert.equal(s.continuous, true);
    assert.equal(s.noArchitectureChanges, true);
    assert.equal(s.workspaceOnly, true);
    assert.ok(s.gate.executable);
    assert.ok(s.gate.autoProgression);
    assert.ok(s.gate.liveValidation);
    assert.ok(s.gate.recoveryReady);
    assert.ok(s.workspaceState.currentSprintId);
    assert.ok(s.liveSprints.length >= 1);
    assert.ok(s.liveSprints.some((x) => x.status === "active"));
    assert.equal(s.workers.length, 4);
    assert.deepEqual(
      s.workers.map((w) => w.id),
      ["cursor", "claude", "qa", "github"],
    );
    assert.ok(s.pipeline.some((p) => p.workerId === "cursor"));
    assert.ok(s.liveValidation.length > 0);
    assert.ok(s.liveValidation.every((v) => v.result !== "FAIL"));
    assert.ok(s.recovery.resumable);
    assert.ok(s.recovery.lastSprintId);
    assert.ok(s.coaching.length >= 1);
    assert.ok(s.analytics.qualityScore >= 0);
    assert.ok(s.timeline.some((t) => t.kind === "launch"));

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "ai-factory/README.md",
      "ai-factory/runtime.md",
      "ai-factory/workspace-state.md",
      "ai-factory/live-sprints.md",
      "ai-factory/workers.md",
      "ai-factory/validation.md",
      "ai-factory/recovery.md",
      "ai-factory/diff.md",
      "ai-factory/coaching.md",
      "ai-factory/analytics.md",
      "ai-factory/timeline.md",
      "ai-factory/snapshot.json",
      "ai-factory/ai-factory.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/from\s+["']react["']/.test(blob), false);
    assert.equal(/useState\s*\(/.test(blob), false);
    assert.ok(/No architecture changes/i.test(blob));
    assert.ok(/auto-starts|auto start/i.test(blob));
  });

  it("runs live validation only on approved workspace paths", () => {
    const { cursorPackage } = buildFixtures();
    const checks = runLiveValidation({
      cursorPackage,
      state: {
        currentSprintId: cursorPackage.sprints[0]!.id,
        currentSprintName: cursorPackage.sprints[0]!.name,
        currentFile: cursorPackage.sprints[0]!.files[0] ?? null,
        currentTaskId: cursorPackage.sprints[0]!.tasks[0]?.id ?? null,
        currentTaskTitle: cursorPackage.sprints[0]!.tasks[0]?.title ?? null,
        workerId: "cursor",
        reviewStatus: "pending",
        checkpointId: null,
        validationSummary: "ok",
        estimatedCompletionPercent: 10,
        completedTaskIds: [],
        blockedTaskIds: [],
        activeFiles: cursorPackage.sprints[0]!.files.slice(0, 3),
      },
      now: new Date().toISOString(),
    });
    assert.ok(checks.length >= 4);
    assert.ok(checks.every((c) => ["lint", "build", "test", "architecture"].includes(c.kind)));
    assert.ok(checks.every((c) => c.result === "PASS"));
  });

  it("resumes from previous checkpoint without inventing sprints", () => {
    const { spec, cursorPackage } = buildFixtures();
    const first = createAiFactorySession({
      id: "afs-1",
      version: 1,
      inputs: {
        projectId: "p1",
        startupName: "Acme",
        projectSpecification: spec,
        cursorPackage,
        uagSessionId: "uag-1",
        uagSessionVersion: 1,
      },
    });
    assert.equal(first.status, "running");
    assert.ok(first.snapshot.workspaceState.currentSprintId);

    const secondSnap = assembleAiFactory({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: spec,
      cursorPackage,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
      previous: first,
    });
    assert.equal(
      secondSnap.liveSprints.length,
      first.snapshot.liveSprints.length,
    );
    assert.ok(secondSnap.timeline.some((t) => t.kind === "recovery"));
    assert.equal(
      secondSnap.liveSprints.map((s) => s.sprintId).join(","),
      cursorPackage.sprints.map((s) => s.id).join(","),
    );

    const exported = exportAiFactoryArtifacts(first, "json");
    assert.ok(exported.filename);
    assert.ok(exported.artifactCount > 0);
  });
});
