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
import {
  createImplementationFactorySession,
  exportImplementationFactoryArtifacts,
  generateImplementationFactory,
  planRegeneration,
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

function buildInputs() {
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
      decision: ["Modular Monolith", "Hexagonal"],
      rationale: "Simple",
    },
    databaseArchitecture: {
      orm: { choice: "Prisma" },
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

  const projectSpecification = createProjectAssemblySession({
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

  return {
    projectId: "p1",
    startupName: "Acme",
    projectSpecification,
    domainModel,
    engineeringSession,
    buildPlan,
    backendPackage,
    databasePackage,
    apiPackage,
    frontendPackage,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
    previous: null,
  };
}

describe("implementation factory", () => {
  it("generates real source code from approved packages via UAG", () => {
    const inputs = buildInputs();
    const result = generateImplementationFactory(inputs);
    const s = result.package.snapshot;

    assert.equal(s.realSourceCode, true);
    assert.equal(s.noInvention, true);
    assert.equal(s.respectsEngineeringBrain, true);
    assert.equal(s.respectsBuildPlan, true);
    assert.ok(s.gate.accepted, s.gate.reason);
    assert.ok(s.files.length > 10);
    assert.ok(s.stats.testCount > 0);
    assert.ok(s.docs.length >= 4);
    assert.ok(s.coverage.lines > 0);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    assert.ok(paths.some((p) => p.endsWith("schema.prisma")));
    assert.ok(paths.some((p) => p.endsWith("openapi.yaml")));
    assert.ok(paths.some((p) => p.includes("/domain/")));
    assert.ok(paths.some((p) => p.includes("/api/")));
    assert.ok(paths.some((p) => p.includes("/frontend/")));
    assert.ok(paths.some((p) => p.includes("/tests/")));
    assert.ok(paths.includes("implementation/README.md"));
    assert.ok(paths.includes("implementation/docs/ARCHITECTURE.md"));
    assert.ok(paths.includes("implementation/coverage/coverage-summary.json"));

    const prisma = s.files.find((f) => f.kind === "prisma_schema");
    assert.ok(prisma);
    assert.ok(/model\s+\w+\s*\{/.test(prisma!.content));

    const sql = s.files.find((f) => f.kind === "migration");
    assert.ok(sql);
    assert.ok(/CREATE\s+TABLE/i.test(sql!.content));
  });

  it("supports incremental regeneration of changed modules only", () => {
    const inputs = buildInputs();
    const first = createImplementationFactorySession({
      id: "ifs-1",
      version: 1,
      inputs,
    });
    assert.equal(first.status, "completed");
    assert.ok(first.snapshot.regeneration.fullRebuild);

    const plan = planRegeneration({
      modules: first.snapshot.modules.map((m, i) =>
        i === 0 ? { ...m, changeToken: `${m.changeToken}__changed` } : m,
      ),
      previous: first,
    });
    // When we change token on assemble side, use changedModuleIds
    const second = generateImplementationFactory({
      ...inputs,
      previous: first,
      changedModuleIds: first.snapshot.modules[0]
        ? [first.snapshot.modules[0].sourceModuleId]
        : [],
    });
    assert.equal(second.package.snapshot.regeneration.fullRebuild, false);
    assert.ok(
      second.package.snapshot.regeneration.regeneratedModuleIds.length >= 1,
    );
    assert.ok(second.package.snapshot.regeneration.reason.includes("Incremental"));
    void plan;

    const exported = exportImplementationFactoryArtifacts(first, "json");
    assert.ok(exported.filename);
    assert.ok(exported.artifactCount > 0);
  });

  it("does not invent modules outside Backend Package", () => {
    const inputs = buildInputs();
    const result = generateImplementationFactory(inputs);
    const approved = new Set(inputs.backendPackage.modules.map((m) => m.id));
    for (const m of result.package.snapshot.modules) {
      assert.ok(approved.has(m.sourceModuleId));
    }
    for (const f of result.package.snapshot.files) {
      if (f.moduleId) assert.ok(approved.has(f.moduleId));
    }
  });
});
