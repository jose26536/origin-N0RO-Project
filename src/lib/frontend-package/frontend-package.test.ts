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
import {
  discoverFrontendSurfaces,
  generateFrontendPackage,
  exportFrontendPackageArtifacts,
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
      security: { controls: ["TLS"] },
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

  const backendPackage = {
    ...generateBackendPackage({
      projectId: "proj-1",
      startupName: "Acme",
      requirements,
      useCases: ucPkg,
      domainModel,
      engineeringSession,
      buildPlan,
      uagSessionId: "uag-1",
      uagSessionVersion: 1,
    }).package,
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
    ...generateDatabasePackage({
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
    }).package,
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
    ...generateApiPackage({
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
    }).package,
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
    apiPackage,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
  };
}

describe("frontend package generator", () => {
  it("discovers screens from use cases and api resources only", () => {
    const inputs = buildInputs();
    const discovered = discoverFrontendSurfaces({
      useCases: inputs.useCases,
      apiPackage: inputs.apiPackage,
    });
    assert.ok(discovered.screens.length > 0);
    assert.equal(discovered.layouts.length, 6);
    assert.ok(discovered.components.length > 0);
    assert.ok(discovered.navigation.tree.length > 0);
    assert.ok(discovered.flows.some((f) => f.id === "FLOW-navigation"));
  });

  it("generates architecture package exclusively through UAG", () => {
    const inputs = buildInputs();
    const result = generateFrontendPackage(inputs);
    assert.equal(result.uagErrors.length, 0);
    assert.ok(result.package.screens.length > 0);
    assert.ok(result.package.artifacts.length >= 12);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "frontend-package/README.md",
      "frontend-package/frontend-architecture.md",
      "frontend-package/screens.md",
      "frontend-package/navigation.md",
      "frontend-package/layouts.md",
      "frontend-package/components.md",
      "frontend-package/state-management.md",
      "frontend-package/forms.md",
      "frontend-package/permissions.md",
      "frontend-package/user-flows.md",
      "frontend-package/validation.md",
      "frontend-package/roadmap.md",
      "frontend-package/frontend-package.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    assert.ok(result.package.readiness.dimensions.length >= 8);

    const blob = JSON.stringify(result.package);
    assert.equal(/from\s+["']react["']/i.test(blob), false);
    assert.equal(/useState\s*\(/i.test(blob), false);
    assert.equal(/@tailwind\b/i.test(blob), false);
    assert.equal(/<\s*div\b[^>]*>/i.test(blob), false);
    assert.equal(/className\s*=\s*["'`{]/.test(blob), false);

    assert.ok(
      result.package.artifacts.every(
        (a) => a.generator === "frontend" || a.generator === "uag",
      ),
    );
  });

  it("exports via UAG formats", () => {
    const inputs = buildInputs();
    const generated = generateFrontendPackage(inputs);
    const payload = {
      ...generated.package,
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
    for (const format of ["json", "markdown", "zip", "internal_package"] as const) {
      const pkg = exportFrontendPackageArtifacts(payload, format);
      assert.ok(pkg.body.length > 0);
      assert.equal(pkg.checksum.length, 64);
    }
  });
});
