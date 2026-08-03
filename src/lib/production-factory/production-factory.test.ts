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
import { createImplementationFactorySession } from "@/lib/implementation-factory";
import {
  createProductionFactorySession,
  exportProductionFactoryArtifacts,
  generateProductionFactory,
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
      decision: ["Modular Monolith"],
      rationale: "Simple",
    },
    databaseArchitecture: {
      orm: { choice: "Prisma" },
      database: { choice: "PostgreSQL" },
      cache: { choice: "Redis" },
    },
    securityArchitecture: { id: "sec-1" },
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

  const implementationFactory = createImplementationFactorySession({
    id: "ifs-1",
    version: 1,
    inputs: {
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
    },
  });

  return {
    projectId: "p1",
    startupName: "Acme",
    projectSpecification,
    engineeringSession,
    buildPlan,
    implementationFactory,
    backendPackage,
    databasePackage,
    apiPackage,
    frontendPackage,
    uagSessionId: "uag-1",
    uagSessionVersion: 1,
    previous: null,
  };
}

describe("production factory", () => {
  it("generates production deployment package via UAG with readiness PASS", () => {
    const inputs = buildInputs();
    assert.equal(inputs.implementationFactory.snapshot.gate.accepted, true);

    const result = generateProductionFactory(inputs);
    const s = result.package.snapshot;

    assert.equal(s.noBusinessLogicInvented, true);
    assert.equal(s.respectsEngineeringBrain, true);
    assert.ok(s.gate.accepted, s.gate.reason);
    assert.ok(s.readiness.pass);
    assert.ok(s.readiness.score >= 80);
    assert.equal(s.validation.docker, "PASS");
    assert.equal(s.validation.cicd, "PASS");
    assert.equal(s.validation.security, "PASS");
    assert.ok(s.release.version);
    assert.ok(s.plans.length >= 7);
    assert.ok(s.infrastructure.some((c) => /postgres|PostgreSQL/i.test(c.name)));

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "production/docker/Dockerfile",
      "production/docker/docker-compose.yml",
      "production/kubernetes/deployment.yaml",
      "production/helm/Chart.yaml",
      "production/platforms/railway.json",
      "production/platforms/vercel.json",
      "production/platforms/fly.toml",
      "production/cicd/github-actions.yml",
      "production/cicd/gitlab-ci.yml",
      "production/env/.env.example",
      "production/env/production.env",
      "production/monitoring/prometheus.yml",
      "production/security/SECRETS_POLICY.md",
      "production/release/VERSION",
      "production/release/CHANGELOG.md",
      "production/plans/ONE_CLICK_DEPLOYMENT.md",
      "production/PRODUCTION_READINESS.md",
      "production/production-factory.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }

    const dockerfile = s.artifacts.find((a) => a.kind === "dockerfile");
    assert.ok(dockerfile);
    assert.ok(/FROM node/i.test(dockerfile!.content));

    const env = s.artifacts.find((a) => a.path.endsWith("production.env"));
    assert.ok(env);
    assert.ok(/REPLACE_ME|CHANGE_ME|PASSWORD@HOST/.test(env!.content));
  });

  it("creates versioned session and exports", () => {
    const inputs = buildInputs();
    const session = createProductionFactorySession({
      id: "pfs-1",
      version: 1,
      inputs,
    });
    assert.equal(session.status, "completed");
    assert.ok(session.snapshot.readiness.pass);
    assert.ok(session.history[0]?.note.includes("readiness"));

    const exported = exportProductionFactoryArtifacts(session, "json");
    assert.ok(exported.filename);
    assert.ok(exported.artifactCount > 0);
  });
});
