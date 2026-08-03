import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveUseCases } from "@/lib/use-cases/derive";
import type { FunctionalRequirement } from "@/lib/requirements";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import { buildDomainModelPackage } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import {
  discoverBackendModules,
  generateBackendPackage,
  exportBackendPackageArtifacts,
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
    ctoReview: { id: "cto-1", status: "approved" },
  } as unknown as EngineeringSessionPayload;

  const buildPlan = {
    id: "bp-1",
    version: 1,
    status: "approved",
    phases: [
      {
        id: "PH-002",
        name: "Backend",
        order: 2,
        packages: ["Backend", "Authentication"],
        storyPoints: 21,
        complexity: "high",
        durationDays: 10,
        risk: "medium",
      },
    ],
  } as unknown as BuildPlanPayload;

  return {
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
}

describe("backend package generator", () => {
  it("discovers modules only from domain model without inventing names", () => {
    const inputs = buildInputs();
    const { modules } = discoverBackendModules({
      domainModel: inputs.domainModel,
      useCases: inputs.useCases,
    });
    assert.ok(modules.length > 0);
    const known = new Set([
      ...inputs.domainModel.modules.map((m) => m.name),
      ...inputs.domainModel.boundedContexts.map((c) => `${c.name} Module`),
    ]);
    for (const mod of modules) {
      assert.ok(known.has(mod.name), `unexpected module ${mod.name}`);
      assert.ok(mod.boundedContextId);
    }
  });

  it("generates architecture package exclusively through UAG", () => {
    const inputs = buildInputs();
    const result = generateBackendPackage(inputs);
    assert.equal(result.uagErrors.length, 0);
    assert.ok(result.package.modules.length > 0);
    assert.ok(result.package.artifacts.length >= 7);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "backend-package/README.md",
      "backend-package/architecture.md",
      "backend-package/folder-tree.md",
      "backend-package/dependency-graph.md",
      "backend-package/implementation-roadmap.md",
      "backend-package/module-manifest.json",
      "backend-package/backend-package.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    assert.ok(result.package.architecture.layerDiagramMermaid.includes("flowchart"));
    assert.ok(
      result.package.architecture.dependencyGraphMermaid.includes("flowchart"),
    );
    assert.ok(result.package.readiness.overall >= 0);
    assert.ok(result.package.readiness.dimensions.length >= 8);
    assert.ok(result.package.roadmap.length === result.package.modules.length);

    const blob = JSON.stringify(result.package);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);
    assert.equal(/prisma\./i.test(blob), false);
    assert.equal(/class\s+\w+Controller/i.test(blob), false);
    assert.equal(/class\s+\w+Service/i.test(blob), false);
    assert.equal(/class\s+\w+Repository/i.test(blob), false);
    assert.equal(/interface\s+\w+Dto/i.test(blob), false);

    assert.ok(
      result.package.artifacts.every(
        (a) => a.generator === "backend" || a.generator === "uag",
      ),
    );
  });

  it("exports via UAG export formats", () => {
    const inputs = buildInputs();
    const generated = generateBackendPackage(inputs);
    const payload = {
      ...generated.package,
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
    for (const format of ["json", "markdown", "zip", "internal_package"] as const) {
      const pkg = exportBackendPackageArtifacts(payload, format);
      assert.ok(pkg.body.length > 0);
      assert.equal(pkg.checksum.length, 64);
    }
  });
});
