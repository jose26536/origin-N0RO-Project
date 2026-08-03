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
import {
  discoverDatabaseModel,
  generateDatabasePackage,
  exportDatabasePackageArtifacts,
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

function buildInputs() {
  const functional = [
    fr({
      id: "FR-001",
      title: "Authenticate user",
      description: "Users must sign in with credentials securely.",
      priority: "must",
    }),
    fr({
      id: "FR-002",
      title: "Manage projects",
      description: "Users create and update projects for their organization.",
      priority: "must",
    }),
    fr({
      id: "FR-003",
      title: "Process payments",
      description: "Users pay invoices through the billing flow.",
      priority: "should",
    }),
  ];
  const useCases = deriveUseCases(functional);
  const requirements = {
    id: "req-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    blueprintVersion: 1,
    intelligenceVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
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
    diff: {
      fromVersion: null,
      toVersion: 1,
      summary: "fixture",
      addedRequirementIds: [],
      removedRequirementIds: [],
      changedRequirementIds: [],
    },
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
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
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
    diff: {
      fromVersion: null,
      toVersion: 1,
      summary: "fixture",
      addedUseCaseIds: [],
      removedUseCaseIds: [],
      changedUseCaseIds: [],
    },
    comments: [],
  } as unknown as UseCasesPackagePayload;

  const domainModel = buildDomainModelPackage({
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    requirements,
    useCases: ucPkg,
  });

  const engineeringSession = {
    id: "eng-1",
    version: 1,
    status: "approved",
    softwareArchitecture: {
      id: "sa-1",
      decision: ["Modular Monolith", "Hexagonal"],
    },
    backendArchitecture: {
      id: "be-1",
      api: { style: "REST", primary: "REST" },
    },
    databaseArchitecture: {
      id: "db-1",
      decision: "Relational operational store with separate read projections",
      database: "PostgreSQL",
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
        name: "Core Infrastructure",
        order: 1,
        packages: ["Database", "Documentation"],
        storyPoints: 13,
        complexity: "medium",
        durationDays: 7,
        risk: "medium",
      },
    ],
  } as unknown as BuildPlanPayload;

  const backendGenerated = generateBackendPackage({
    projectId: "proj-1",
    startupName: "Acme",
    requirements,
    useCases: ucPkg,
    domainModel,
    engineeringSession,
    buildPlan,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
  });

  const backendPackage = {
    ...backendGenerated.package,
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

  return {
    projectId: "proj-1",
    startupName: "Acme",
    requirements,
    useCases: ucPkg,
    domainModel,
    engineeringSession,
    buildPlan,
    backendPackage,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
  };
}

describe("database package generator", () => {
  it("discovers entities only from domain model", () => {
    const inputs = buildInputs();
    const discovered = discoverDatabaseModel(inputs.domainModel);
    assert.ok(discovered.entities.length > 0);
    const known = new Set(inputs.domainModel.entities.map((e) => e.id));
    for (const e of discovered.entities) {
      assert.ok(known.has(e.id));
      assert.ok(e.ownerContextId);
      assert.ok(e.lifecycle.length >= 4);
    }
  });

  it("generates architecture package exclusively through UAG without SQL/Prisma", () => {
    const inputs = buildInputs();
    const result = generateDatabasePackage(inputs);
    assert.equal(result.uagErrors.length, 0);
    assert.ok(result.package.entities.length > 0);
    assert.ok(result.package.artifacts.length >= 10);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "database-package/README.md",
      "database-package/data-architecture.md",
      "database-package/entity-map.md",
      "database-package/aggregate-map.md",
      "database-package/relationships.md",
      "database-package/storage-strategy.md",
      "database-package/read-models.md",
      "database-package/lifecycle.md",
      "database-package/validation.md",
      "database-package/roadmap.md",
      "database-package/database-package.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    assert.ok(result.package.architecture.entityGraphMermaid.length > 0);
    assert.ok(result.package.architecture.storageLayers.length >= 8);
    assert.ok(result.package.readiness.dimensions.length >= 7);
    assert.ok(result.package.readiness.overall >= 0);

    const blob = JSON.stringify(result.package);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);
    assert.equal(/ALTER\s+TABLE/i.test(blob), false);
    assert.equal(/prisma\./i.test(blob), false);
    assert.equal(/datasource\s+/i.test(blob), false);
    assert.equal(/CREATE\s+INDEX/i.test(blob), false);
    assert.equal(/CREATE\s+TRIGGER/i.test(blob), false);

    assert.ok(
      result.package.artifacts.every(
        (a) => a.generator === "database" || a.generator === "uag",
      ),
    );
  });

  it("exports via UAG formats", () => {
    const inputs = buildInputs();
    const generated = generateDatabasePackage(inputs);
    const payload = {
      ...generated.package,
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
    for (const format of ["json", "markdown", "zip", "internal_package"] as const) {
      const pkg = exportDatabasePackageArtifacts(payload, format);
      assert.ok(pkg.body.length > 0);
      assert.equal(pkg.checksum.length, 64);
    }
  });
});
