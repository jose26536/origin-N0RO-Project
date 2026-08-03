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
import {
  discoverApiResources,
  generateApiPackage,
  exportApiPackageArtifacts,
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
      authentication: { strategies: ["OIDC"] },
      authorization: { models: ["RBAC"] },
      security: { controls: ["TLS", "Input validation"] },
    },
    databaseArchitecture: {
      id: "db-1",
      decision: "Relational operational store",
      database: "PostgreSQL",
    },
    apiArchitecture: {
      id: "api-1",
      apiStyle: "REST",
      decision: "Resource-oriented REST API",
      versioning: { strategy: "URI Versioning" },
      pagination: { strategy: "Cursor" },
      security: { controls: ["OAuth scopes"] },
      relatedContexts: ["Authentication", "Projects"],
      relatedUseCases: useCases.map((u) => u.id).slice(0, 5),
    },
    ctoReview: { id: "cto-1", status: "approved" },
  } as unknown as EngineeringSessionPayload;

  const buildPlan = {
    id: "bp-1",
    version: 1,
    status: "approved",
    phases: [
      {
        id: "PH-003",
        name: "API",
        order: 3,
        packages: ["API", "Security Hardening"],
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

  const databaseGenerated = generateDatabasePackage({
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
  });
  const databasePackage = {
    ...databaseGenerated.package,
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

  return {
    projectId: "proj-1",
    startupName: "Acme",
    requirements,
    useCases: ucPkg,
    domainModel,
    engineeringSession,
    buildPlan,
    backendPackage,
    databasePackage,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
  };
}

describe("api package generator", () => {
  it("discovers resources only from domain entities and contexts", () => {
    const inputs = buildInputs();
    const discovered = discoverApiResources({
      domainModel: inputs.domainModel,
      useCases: inputs.useCases,
    });
    assert.ok(discovered.resources.length > 0);
    const entityNames = new Set(
      inputs.domainModel.entities
        .filter((e) => e.kind === "entity" || e.kind === "aggregate_root")
        .map((e) => e.name),
    );
    const contextNames = new Set(
      inputs.domainModel.boundedContexts.map((c) => c.name),
    );
    for (const r of discovered.resources) {
      assert.ok(
        entityNames.has(r.name) || contextNames.has(r.name),
        `unexpected resource ${r.name}`,
      );
      assert.ok(r.ownerContextId);
      assert.ok(r.operations.length > 0);
    }
  });

  it("generates architecture package exclusively through UAG", () => {
    const inputs = buildInputs();
    const result = generateApiPackage(inputs);
    assert.equal(result.uagErrors.length, 0);
    assert.ok(result.package.resources.length > 0);
    assert.ok(result.package.operations.length > 0);
    assert.ok(result.package.contracts.length > 0);
    assert.ok(result.package.artifacts.length >= 11);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "api-package/README.md",
      "api-package/api-architecture.md",
      "api-package/resources.md",
      "api-package/contracts.md",
      "api-package/operations.md",
      "api-package/security.md",
      "api-package/pagination.md",
      "api-package/versioning.md",
      "api-package/events.md",
      "api-package/validation.md",
      "api-package/roadmap.md",
      "api-package/api-package.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    assert.equal(result.package.architecture.pagination.primary, "cursor");
    assert.ok(result.package.architecture.versioning.policy.length > 0);
    assert.ok(result.package.readiness.dimensions.length >= 7);

    const blob = JSON.stringify(result.package);
    assert.equal(/openapi\.(json|ya?ml)/i.test(blob), false);
    assert.equal(/class\s+\w+Controller/i.test(blob), false);
    assert.equal(/class\s+\w+Dto/i.test(blob), false);
    assert.equal(/app\.(get|post)\s*\(/i.test(blob), false);
    assert.equal(/graphql\s*\{/i.test(blob), false);

    assert.ok(
      result.package.artifacts.every(
        (a) => a.generator === "api" || a.generator === "uag",
      ),
    );
  });

  it("exports via UAG formats", () => {
    const inputs = buildInputs();
    const generated = generateApiPackage(inputs);
    const payload = {
      ...generated.package,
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
    for (const format of ["json", "markdown", "zip", "internal_package"] as const) {
      const pkg = exportApiPackageArtifacts(payload, format);
      assert.ok(pkg.body.length > 0);
      assert.equal(pkg.checksum.length, 64);
    }
  });
});
