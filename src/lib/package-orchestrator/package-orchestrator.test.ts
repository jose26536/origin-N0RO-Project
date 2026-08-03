import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCursorPackageSession } from "@/lib/cursor-package";
import {
  buildExecutionGraph,
  createOrchestratorSession,
  ensureBuiltinPackagesRegistered,
  listPackages,
  selectPackagesToRun,
  checksumProjectSpecification,
} from "./index";
import { clearRegistryForTests } from "./registry";
import { resetBuiltinRegistrationForTests } from "./packages/register";

// Reuse cursor test fixture via dynamic import of assembly chain
import { deriveUseCases } from "@/lib/use-cases/derive";
import type { FunctionalRequirement, RequirementsPackagePayload } from "@/lib/requirements";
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
    acceptanceCriteria: ["Success path works"],
    estimatedStoryPoints: 5,
    estimatedDevelopmentTime: "3–5 days",
    testabilityScore: {
      value: 70,
      factors: [{ label: "criteria", contribution: 30, note: "ok" }],
    },
    status: "proposed",
    sources: [
      { layer: "blueprint", section: "technical", ref: "blueprint.technical" },
    ],
    ...partial,
  };
}

function buildSpec() {
  const functional = [
    fr({
      id: "FR-001",
      title: "Authenticate user",
      description: "Sign in securely.",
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
  } as unknown as RequirementsPackagePayload;
  const ucPkg = {
    id: "uc-1",
    projectId: "proj-1",
    version: 1,
    status: "approved",
    useCases,
    coverage: {
      coveredRequirementIds: ["FR-001"],
      uncoveredRequirementIds: [],
      coveragePercent: 100,
    },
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

describe("package orchestrator", () => {
  it("registers builtin packages without cycles", () => {
    clearRegistryForTests();
    resetBuiltinRegistrationForTests();
    ensureBuiltinPackagesRegistered();
    const pkgs = listPackages();
    assert.ok(pkgs.some((p) => p.id === "cursor"));
    assert.ok(pkgs.some((p) => p.id === "claude"));
    assert.ok(pkgs.some((p) => p.id === "github"));
    assert.ok(pkgs.some((p) => p.id === "production"));
    const graph = buildExecutionGraph(pkgs);
    assert.equal(graph.cycles.length, 0);
    assert.ok(graph.waves.length >= 2);
  });

  it("skips unaffected packages when checksum unchanged", () => {
    clearRegistryForTests();
    resetBuiltinRegistrationForTests();
    ensureBuiltinPackagesRegistered();
    const pkgs = listPackages();
    const selection = selectPackagesToRun({
      packages: pkgs,
      changeSet: {
        previousChecksum: "same",
        currentChecksum: "same",
        changed: [],
      },
      artifactBus: pkgs.map((p) => ({
        id: crypto.randomUUID(),
        packageId: p.id,
        kind: p.produces[0] ?? p.id,
        version: 1,
        checksum: "x",
        paths: [],
        createdAt: new Date().toISOString(),
        verified: true,
      })),
    });
    assert.equal(selection.toRun.length, 0);
    assert.equal(selection.skipped.length, pkgs.length);
  });

  it("orchestrates packages from project specification via UAG", () => {
    clearRegistryForTests();
    resetBuiltinRegistrationForTests();
    ensureBuiltinPackagesRegistered();
    const spec = buildSpec();
    const session = createOrchestratorSession({
      id: "orch-1",
      version: 1,
      inputs: {
        projectId: "proj-1",
        startupName: "Acme",
        projectSpecification: spec,
        uagSessionId: "uag-1",
        uagSessionVersion: 1,
      },
    });
    assert.ok(session.progressPercent > 0);
    assert.ok(session.artifactBus.length > 0);
    assert.ok(
      session.artifacts.some(
        (a) => a.metadata.path === "package-orchestrator/README.md",
      ),
    );
    assert.ok(checksumProjectSpecification(spec).startsWith("spec_"));
    // cursor package still independently generatable
    const cursor = createCursorPackageSession({
      id: "cps-1",
      version: 1,
      inputs: {
        projectId: "proj-1",
        startupName: "Acme",
        projectSpecification: spec,
        uagSessionId: "uag-1",
        uagSessionVersion: 1,
      },
    });
    assert.ok(cursor.sprints.length >= 1);
  });
});
