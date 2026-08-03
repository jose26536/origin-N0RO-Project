import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createProjectAssemblySession } from "@/lib/project-assembly";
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
import {
  generateGitHubPackage,
  createGitHubPackageSession,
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

function spec() {
  const functional = [
    fr({
      id: "FR-001",
      title: "Auth",
      description: "Auth",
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
      coveredRequirementIds: ["FR-001"],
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
        id: "PH-004",
        name: "Frontend",
        order: 4,
        packages: ["Frontend"],
        storyPoints: 8,
        complexity: "medium",
        durationDays: 5,
        risk: "low",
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
  return createProjectAssemblySession({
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
}

describe("github package generator", () => {
  it("produces collaboration workspace via UAG", () => {
    const projectSpecification = spec();
    const result = generateGitHubPackage({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });
    const paths = result.package.artifacts.map((a) => a.metadata.path);
    assert.ok(paths.includes("github-package/BRANCH_STRATEGY.md"));
    assert.ok(paths.includes("github-package/.github/pull_request_template.md"));
    assert.ok(paths.includes("github-package/CODEOWNERS.md"));
    assert.ok(paths.includes("github-package/MILESTONES.md"));
    assert.ok(result.package.milestones.length >= 2);
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);

    const session = createGitHubPackageSession({
      id: "gh-1",
      version: 1,
      inputs: {
        projectId: "p1",
        startupName: "Acme",
        projectSpecification,
        uagSessionId: "uag",
        uagSessionVersion: 1,
      },
    });
    assert.equal(session.version, 1);
  });
});
