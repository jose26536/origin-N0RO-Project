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
import { createProjectAssemblySession } from "@/lib/project-assembly";
import { createCursorPackageSession } from "@/lib/cursor-package";
import { createClaudePackageSession } from "@/lib/claude-package";
import { createGitHubPackageSession } from "@/lib/github-package";
import {
  assembleControlCenterSnapshot,
  createControlCenterSession,
  generateControlCenter,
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

function buildPackages() {
  const functional = [
    fr({
      id: "FR-001",
      title: "Authenticate user",
      description: "Auth",
      priority: "P0",
    }),
    fr({
      id: "FR-002",
      title: "Process payments",
      description: "Pay",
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
  } as unknown as RequirementsPackagePayload;
  const ucPkg = {
    id: "uc-1",
    projectId: "p1",
    version: 1,
    status: "approved",
    useCases,
    coverage: {
      coveredRequirementIds: functional.map((f) => f.id),
      uncoveredRequirementIds: [],
      coveragePercent: 100,
    },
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
    id: "e1",
    version: 1,
    status: "approved",
    softwareArchitecture: {
      id: "sa",
      decision: ["Modular Monolith"],
      rationale: "x",
    },
    ctoReview: { status: "approved" },
  } as unknown as EngineeringSessionPayload;
  const buildPlan = {
    id: "bp",
    version: 1,
    status: "approved",
    phases: [
      {
        id: "PH-001",
        name: "Database",
        order: 1,
        packages: ["Database"],
        storyPoints: 5,
        complexity: "low",
        durationDays: 3,
        risk: "low",
      },
      {
        id: "PH-002",
        name: "Backend",
        order: 2,
        packages: ["Backend"],
        storyPoints: 8,
        complexity: "medium",
        durationDays: 5,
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
    uagSessionId: "uag",
    uagSessionVersion: 1,
  };
  const backendPackage = {
    ...generateBackendPackage(base).package,
    id: "b",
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
    id: "d",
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
    id: "a",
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
    id: "f",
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
    id: "q",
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
  const projectSpecification = createProjectAssemblySession({
    id: "pas",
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
    id: "cps",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  const claudePackage = createClaudePackageSession({
    id: "cl",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  const githubPackage = createGitHubPackageSession({
    id: "gh",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  return { projectSpecification, cursorPackage, claudePackage, githubPackage };
}

describe("ai development control center", () => {
  it("assembles sprint monitor, workers, gates, and mvp answer", () => {
    const pkgs = buildPackages();
    const snapshot = assembleControlCenterSnapshot({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    assert.ok(snapshot.sprintMonitor.length >= 1);
    assert.equal(snapshot.workers.length, 4);
    assert.ok(snapshot.readiness.layers.length === 5);
    assert.ok(snapshot.mvp.answer.length > 0);
    assert.ok(snapshot.recovery.nextAction.length > 0);
    assert.ok(snapshot.communicationBus.length >= 1);
    assert.ok(snapshot.liveTree.length > 0);
    assert.ok(typeof snapshot.gates.canClaudeReview === "boolean");
  });

  it("generates control center reports exclusively via UAG", () => {
    const pkgs = buildPackages();
    const result = generateControlCenter({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });
    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "control-center/README.md",
      "control-center/sprints.md",
      "control-center/workers.md",
      "control-center/timeline.md",
      "control-center/recovery.md",
      "control-center/risks.md",
      "control-center/control-center.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);

    const session = createControlCenterSession({
      id: "cc-1",
      version: 1,
      inputs: {
        projectId: "p1",
        startupName: "Acme",
        projectSpecification: pkgs.projectSpecification,
        cursorPackage: pkgs.cursorPackage,
        claudePackage: pkgs.claudePackage,
        githubPackage: pkgs.githubPackage,
        orchestrator: null,
        uagSessionId: "uag",
        uagSessionVersion: 1,
      },
    });
    assert.equal(session.version, 1);
    assert.ok(session.snapshot.readiness.overall >= 0);
  });
});
