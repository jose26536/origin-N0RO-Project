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
import { createCursorPackageSession } from "@/lib/cursor-package";
import { createClaudePackageSession } from "@/lib/claude-package";
import {
  assembleSandbox,
  createSandboxSession,
  emptyTrustStore,
  generateSandbox,
  transitionSandboxStatus,
  verifyAiDiff,
  verifyArchitecture,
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
      decision: ["Modular Monolith", "Hexagonal"],
      rationale: "ports",
      status: "approved",
      confidence: 90,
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
  const cursorPackage = createCursorPackageSession({
    id: "cps",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  const claudePackage = createClaudePackageSession({
    id: "cl",
    version: 1,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  return {
    projectSpecification,
    buildPlan,
    engineeringSession,
    requirements,
    useCases: ucPkg,
    domainModel,
    backendPackage,
    databasePackage,
    apiPackage,
    frontendPackage,
    qaPackage,
    cursorPackage,
    claudePackage,
  };
}

function baseInputs() {
  const pkgs = buildPackages();
  return {
    pkgs,
    inputs: {
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      engineeringSession: pkgs.engineeringSession,
      requirements: pkgs.requirements,
      useCases: pkgs.useCases,
      domainModel: pkgs.domainModel,
      backendPackage: pkgs.backendPackage,
      databasePackage: pkgs.databasePackage,
      apiPackage: pkgs.apiPackage,
      frontendPackage: pkgs.frontendPackage,
      qaPackage: pkgs.qaPackage,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: null,
      orchestrator: null,
      controlCenter: null,
      executionOs: null,
      knowledgeGraph: null,
      previousSandbox: null,
      trustStore: emptyTrustStore(),
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  };
}

describe("execution sandbox & artifact verification", () => {
  it("runs isolated sandbox with deterministic architecture verification", () => {
    const { inputs } = baseInputs();
    const arch = verifyArchitecture(inputs);
    assert.equal(arch.result === "PASS" || arch.result === "WARN", true);
    assert.ok(arch.checks.some((c) => c.id === "arch-cycles"));

    const { snapshot } = assembleSandbox(inputs);
    assert.equal(snapshot.isolated, true);
    assert.ok(snapshot.auditTrail.length >= 1);
    assert.ok(snapshot.timeline.some((t) => /Sandbox|Architecture|GitHub/i.test(t.stage)));
  });

  it("locks GitHub until Sandbox PASS and blocks approval otherwise", () => {
    const { inputs } = baseInputs();
    // Force architecture fail via injected cycle
    const broken = {
      ...inputs,
      projectSpecification: {
        ...inputs.projectSpecification,
        specification: {
          ...inputs.projectSpecification.specification,
          dependencies: {
            ...inputs.projectSpecification.specification.dependencies,
            cycles: [["A", "B", "A"]],
          },
        },
      },
    };
    const { snapshot } = assembleSandbox(broken);
    assert.equal(snapshot.gate.githubUnlocked, false);
    assert.equal(snapshot.gate.sprintApprovable, false);
    assert.ok(snapshot.feedback.some((f) => f.autoLoop));

    const { session } = createSandboxSession({
      id: "sb-1",
      version: 1,
      inputs: broken,
    });
    assert.throws(() => transitionSandboxStatus(session, "approved"));
  });

  it("detects unrelated AI diffs against prior fingerprint", () => {
    const { inputs, pkgs } = baseInputs();
    const first = assembleSandbox(inputs);
    const prevSession = {
      id: "prev",
      projectId: "p1",
      startupName: "Acme",
      version: 1,
      status: "completed" as const,
      projectSpecificationId: "pas",
      projectSpecificationVersion: 1,
      snapshot: first.snapshot,
      artifacts: [],
      exports: [],
      history: [],
      comments: [],
      createdAt: "t",
      updatedAt: "t",
      approvedAt: null,
      supersedes: null,
    };
    const focus =
      pkgs.cursorPackage.sprints[0]?.moduleIds?.[0] ??
      pkgs.projectSpecification.specification.modules[0]?.id;
    const outsider = pkgs.projectSpecification.specification.modules.find(
      (m) => m.id !== focus,
    );
    assert.ok(focus);
    assert.ok(outsider);
    const mutated = {
      ...inputs,
      previousSandbox: prevSession,
      cursorPackage: {
        ...pkgs.cursorPackage,
        recovery: {
          ...pkgs.cursorPackage.recovery,
          currentSprintId: pkgs.cursorPackage.sprints[0]?.id ?? null,
        },
        sprints: pkgs.cursorPackage.sprints.map((s, i) =>
          i === 0 ? { ...s, moduleIds: [focus!] } : s,
        ),
      },
      projectSpecification: {
        ...pkgs.projectSpecification,
        version: 2,
        specification: {
          ...pkgs.projectSpecification.specification,
          modules: pkgs.projectSpecification.specification.modules.map((m) =>
            m.id === outsider!.id
              ? { ...m, purpose: "AI accidentally rewrote unrelated module" }
              : m,
          ),
        },
      },
    };
    const diff = verifyAiDiff(mutated);
    assert.ok(diff.findings.some((f) => f.unrelated));
    assert.equal(diff.suite.result, "FAIL");
  });

  it("persists worker trust and generates UAG artifacts without app code", () => {
    const { inputs } = baseInputs();
    const result = generateSandbox(inputs);
    assert.ok(result.nextTrust.version >= 1);
    assert.ok(result.nextTrust.scores.some((s) => s.workerId === "cursor"));
    assert.ok(result.nextTrust.routingPreferences.length >= 1);

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "execution-sandbox/README.md",
      "execution-sandbox/architecture.md",
      "execution-sandbox/security.md",
      "execution-sandbox/ai-diff.md",
      "execution-sandbox/worker-scores.md",
      "execution-sandbox/replay.md",
      "execution-sandbox/validation.md",
      "execution-sandbox/sandbox.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);

    const { session, nextTrust } = createSandboxSession({
      id: "sb-ok",
      version: 1,
      inputs,
    });
    assert.ok(session.snapshot.replay.reconstructable);
    assert.ok(nextTrust.scores[0]!.trustScore >= 0);
    if (session.snapshot.gate.sprintApprovable) {
      const approved = transitionSandboxStatus(session, "approved");
      assert.equal(approved.status, "approved");
    }
  });
});
