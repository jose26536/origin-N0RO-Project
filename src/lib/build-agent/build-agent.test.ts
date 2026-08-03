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
  affectedModules,
  createBuildAgentSession,
  createCheckpoints,
  discoverModules,
  generateBuildAgent,
  mergeWorkerOutputs,
  planIncrementalBuild,
  routeWorkers,
  runCompileMonitor,
  smartRollback,
  buildDependencyGraph,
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
      status: "approved",
      confidence: 80,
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
  return {
    projectSpecification,
    buildPlan,
    backendPackage,
    databasePackage,
    apiPackage,
    frontendPackage,
    qaPackage,
  };
}

function inputs() {
  const pkgs = buildPackages();
  return {
    pkgs,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      backendPackage: pkgs.backendPackage,
      databasePackage: pkgs.databasePackage,
      apiPackage: pkgs.apiPackage,
      frontendPackage: pkgs.frontendPackage,
      qaPackage: pkgs.qaPackage,
      executionOs: null,
      sandbox: null,
      previous: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  };
}

describe("autonomous build agent", () => {
  it("discovers modules only from approved packages and routes parallel workers", () => {
    const { inputs: i } = inputs();
    const { modules, sourcePackages } = discoverModules(i);
    assert.ok(modules.length >= 1);
    assert.ok(sourcePackages.includes("backend"));
    assert.equal(
      modules.every((m) => Boolean(m.sourceId) || m.sourcePackage === "spec"),
      true,
    );

    const assignments = routeWorkers(modules);
    assert.equal(assignments.length, modules.length);
    const groups = new Set(assignments.map((a) => a.parallelGroup));
    assert.ok(groups.size >= 1);
    assert.ok(assignments.every((a) => a.version === 1 && a.auditableNote.length > 0));
  });

  it("builds deterministic dependency graph and incremental rebuild scope", () => {
    const { inputs: i } = inputs();
    const { modules } = discoverModules(i);
    const graph = buildDependencyGraph(modules);
    assert.ok(graph.mermaid.includes("flowchart"));

    const first = createBuildAgentSession({
      id: "ba-1",
      version: 1,
      inputs: i,
    });

    const target = modules[0]!;
    const plan = planIncrementalBuild({
      modules: modules.map((m) =>
        m.id === target.id ? { ...m, changeToken: "changed" } : m,
      ),
      edges: graph.edges,
      previous: first,
      changedModuleIds: [target.id],
    });
    assert.ok(plan.rebuildModuleIds.includes(target.id));
    assert.ok(plan.skippedModuleIds.length >= 0);
    assert.ok(!plan.rebuildModuleIds.includes("invented-module"));

    const affected = affectedModules({
      modules,
      edges: [
        { id: "e1", from: "child", to: target.id, reason: "dep" },
        ...graph.edges,
      ],
      changedModuleIds: [target.id],
    });
    assert.ok(affected.includes(target.id));
  });

  it("merges parallel outputs, compiles after merge, checkpoints and rolls back on failure", () => {
    const { inputs: i } = inputs();
    const { modules } = discoverModules(i);
    const assignments = routeWorkers(modules);
    const rebuildIds = modules.slice(0, 4).map((m) => m.id);
    const merge = mergeWorkerOutputs({
      assignments,
      rebuildModuleIds: rebuildIds,
      modules,
    });
    assert.equal(merge.silentMergeForbidden, true);

    const compile = runCompileMonitor({
      merge,
      incremental: {
        changedModuleIds: rebuildIds,
        rebuildModuleIds: rebuildIds,
        skippedModuleIds: [],
        reason: "test",
      },
      planPhaseCount: 2,
    });
    assert.ok(["PASS", "FAIL", "SKIP"].includes(compile.typescript));

    const checkpoints = createCheckpoints({
      modules,
      assignments,
      rebuildModuleIds: rebuildIds,
      compile,
    });
    assert.ok(checkpoints.every((c) => c.resumable));

    const failingCompile = { ...compile, typescript: "FAIL" as const, build: "FAIL" as const };
    const redCheckpoints = checkpoints.map((c) => ({
      ...c,
      validation: "red" as const,
    }));
    const priorGreen = checkpoints.map((c) => ({
      ...c,
      id: `green-${c.id}`,
      validation: "green" as const,
    }));
    const rollbacks = smartRollback({
      compile: failingCompile,
      checkpoints: redCheckpoints,
      previousGreen: priorGreen,
    });
    assert.ok(rollbacks.length >= 1);
    assert.ok(rollbacks.every((r) => /no full restart/i.test(r.detail)));
  });

  it("generates build-agent artifacts via UAG with execute-only constraints", () => {
    const { inputs: i } = inputs();
    const result = generateBuildAgent(i);
    assert.equal(result.package.snapshot.constraints.executeOnly, true);
    assert.equal(result.package.snapshot.constraints.noArchitectureDecisions, true);
    assert.equal(result.package.snapshot.discovery.inventedForbidden, true);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "build-agent/README.md",
      "build-agent/workers.md",
      "build-agent/incremental.md",
      "build-agent/compile.md",
      "build-agent/merge.md",
      "build-agent/checkpoints.md",
      "build-agent/build-agent.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);

    const session = createBuildAgentSession({ id: "ba-2", version: 1, inputs: i });
    assert.ok(session.snapshot.metrics.modulesTotal >= 1);
    assert.ok(session.snapshot.timeline.some((t) => /Cursor Started|Compile|Merge/i.test(t.action)));
  });
});
