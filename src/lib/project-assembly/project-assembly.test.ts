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
import {
  discoverQaSurfaces,
  generateQaPackage,
} from "@/lib/qa-package";
import {
  assembleProjectSpecification,
  buildProjectTree,
  createProjectAssemblySession,
  validateAssembly,
  mergePackages,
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

function buildChain() {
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
      description: "Users create and update projects for their organization.",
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
      addedIds: [],
      removedIds: [],
      changedIds: [],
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
      decision: ["Modular Monolith", "Hexagonal"],
      rationale: "Fit for modular growth",
    },
    backendArchitecture: {
      id: "be-1",
      api: { style: "REST", primary: "REST" },
    },
    databaseArchitecture: { id: "db-1", decision: "Relational" },
    apiArchitecture: { id: "api-1", apiStyle: "REST" },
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
    ...generateApiPackage({
      ...base,
      backendPackage,
      databasePackage,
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

  return {
    ...base,
    backendPackage,
    databasePackage,
    apiPackage,
    frontendPackage,
    qaPackage,
  };
}

describe("qa package (assembly prerequisite)", () => {
  it("discovers surfaces from frontend, api, and backend only", () => {
    const chain = buildChain();
    const surfaces = discoverQaSurfaces({
      frontendPackage: chain.frontendPackage,
      apiPackage: chain.apiPackage,
      backendPackage: chain.backendPackage,
    });
    assert.ok(surfaces.length > 0);
    assert.ok(surfaces.some((s) => s.kind === "e2e"));
    assert.ok(surfaces.some((s) => s.kind === "contract"));
    assert.ok(surfaces.some((s) => s.kind === "unit"));
  });

  it("generates qa artifacts via UAG without test code", () => {
    const chain = buildChain();
    const result = generateQaPackage(chain);
    assert.ok(result.package.artifacts.length >= 3);
    assert.ok(
      result.package.artifacts.some(
        (a) => a.metadata.path === "qa-package/README.md",
      ),
    );
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/describe\s*\(/.test(blob), false);
    assert.equal(/playwright/i.test(blob), false);
  });
});

describe("project assembly engine", () => {
  it("merges all package layers into assembled modules", () => {
    const chain = buildChain();
    const modules = mergePackages(chain);
    const layers = new Set(modules.map((m) => m.layer));
    assert.ok(layers.has("backend"));
    assert.ok(layers.has("database"));
    assert.ok(layers.has("api"));
    assert.ok(layers.has("frontend"));
    assert.ok(layers.has("qa"));
  });

  it("builds architecture-only folder tree", () => {
    const tree = buildProjectTree();
    assert.ok(tree.some((n) => n.path === "project/backend/"));
    assert.ok(tree.every((n) => n.kind === "folder"));
    assert.equal(tree.some((n) => n.path.endsWith(".ts")), false);
  });

  it("assembles project specification via UAG with required artifacts", () => {
    const chain = buildChain();
    const result = assembleProjectSpecification(chain);
    assert.ok(result.specification.modules.length > 0);
    assert.ok(result.specification.roadmap.length >= 4);
    assert.ok(result.specification.readiness.dimensions.length >= 8);
    const paths = result.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "project-specification/README.md",
      "project-specification/overview.md",
      "project-specification/architecture.md",
      "project-specification/modules.md",
      "project-specification/dependencies.md",
      "project-specification/roadmap.md",
      "project-specification/folder-structure.md",
      "project-specification/validation.md",
      "project-specification/readiness.md",
      "project-specification/project-specification.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/from\s+["']react["']/.test(blob), false);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);
    assert.equal(/system prompt/i.test(blob), false);
  });

  it("reports validation without inventing modules", () => {
    const chain = buildChain();
    const modules = mergePackages(chain);
    const issues = validateAssembly({
      inputs: chain,
      modules,
      edges: [],
      cycles: [],
      roadmapLength: chain.buildPlan.phases.length,
    });
    assert.equal(
      issues.some((i) => i.type === "missing_package"),
      false,
    );
  });

  it("creates versioned assembly session", () => {
    const chain = buildChain();
    const session = createProjectAssemblySession({
      id: "pas-1",
      version: 1,
      inputs: chain,
    });
    assert.equal(session.version, 1);
    assert.ok(
      session.status === "completed" || session.status === "failed",
    );
    assert.equal(session.packageVersions.frontend, 1);
    assert.equal(session.packageVersions.qa, 1);
  });
});
