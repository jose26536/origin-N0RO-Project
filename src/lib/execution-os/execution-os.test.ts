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
import { createGitHubPackageSession } from "@/lib/github-package";
import {
  assembleExecutionOs,
  createExecutionOsSession,
  generateExecutionOs,
  searchMessages,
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
  let claudePackage = createClaudePackageSession({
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
  // Inject a security negotiation trigger
  claudePackage = {
    ...claudePackage,
    reviews: [
      ...claudePackage.reviews,
      {
        id: "sec-1",
        title: "Security review",
        findings: ["JWT rotation gap"],
        risks: ["Security issue in auth boundary"],
        recommendations: ["Harden session store"],
        score: 70,
      },
    ],
  };
  const githubPackage = createGitHubPackageSession({
    id: "gh",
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
    cursorPackage,
    claudePackage,
    githubPackage,
  };
}

describe("autonomous multi-agent execution os", () => {
  it("builds structured bus messages and searchable log", () => {
    const pkgs = buildPackages();
    const snapshot = assembleExecutionOs({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: null,
      controlCenter: null,
      knowledgeGraph: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    assert.ok(snapshot.bus.length >= 3);
    assert.ok(
      snapshot.bus.some(
        (m) => m.from === "cursor" && m.to === "claude" && m.type === "Review Request",
      ),
    );
    assert.ok(snapshot.bus.every((m) => m.searchableText.length > 0));
    const hits = searchMessages(snapshot.bus, "Review Request");
    assert.ok(hits.length >= 1);
  });

  it("supervisor schedules, delegates security, and audits decisions", () => {
    const pkgs = buildPackages();
    const snapshot = assembleExecutionOs({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: null,
      controlCenter: null,
      knowledgeGraph: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    assert.ok(snapshot.supervisor.decisions.length >= 1);
    assert.ok(snapshot.auditTrail.length === snapshot.supervisor.decisions.length);
    assert.ok(snapshot.delegations.some((d) => d.toWorker === "security"));
    assert.ok(snapshot.negotiations.some((n) => n.scope === "security" || /Security/i.test(n.issue)));
    assert.ok(snapshot.workers.some((w) => w.id === "supervisor"));
    assert.ok(
      snapshot.workers.every((w) =>
        [
          "idle",
          "running",
          "waiting",
          "review",
          "blocked",
          "recovering",
          "completed",
          "failed",
        ].includes(w.state),
      ),
    );
  });

  it("recovery resumes without full pipeline restart", () => {
    const pkgs = buildPackages();
    const snapshot = assembleExecutionOs({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      cursorPackage: {
        ...pkgs.cursorPackage,
        recovery: {
          ...pkgs.cursorPackage.recovery,
          remainingTaskIds: ["t1", "t2"],
          resumeInstructions: ["Resume last file", "Continue last artifact"],
        },
      },
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: {
        id: "orch",
        projectId: "p1",
        startupName: "Acme",
        version: 1,
        status: "failed",
        projectSpecificationId: "pas",
        projectSpecificationVersion: 1,
        progressPercent: 40,
        waves: [],
        checkpoints: [],
        artifactBus: [],
        recoveryPoint: {
          lastSuccessfulPackageId: "cursor",
          resumeFrom: "claude",
        },
        failures: [
          {
            id: "f1",
            packageId: "claude",
            message: "review interrupted",
            createdAt: "t",
          },
        ],
        changeDetection: {
          specChecksum: "x",
          changeKinds: [],
        },
        artifacts: [],
        exports: [],
        history: [],
        comments: [],
        createdAt: "t",
        updatedAt: "t",
        approvedAt: null,
        supersedes: null,
        uagSessionId: "uag",
        uagSessionVersion: 1,
      } as never,
      controlCenter: null,
      knowledgeGraph: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    assert.ok(snapshot.recovery.checkpoints.length >= 1);
    assert.ok(
      snapshot.recovery.checkpoints.every((c) => c.canResumeWithoutFullRestart),
    );
    assert.ok(
      snapshot.supervisor.decisions.some((d) => d.kind === "recover"),
    );
    assert.ok(snapshot.timeline.some((t) => /Cursor Started|Claude Review|QA|GitHub/i.test(t.action)));
    assert.ok(snapshot.heatmap.length >= 4);
    assert.ok(snapshot.metrics.collaborationScore >= 0);
    assert.ok(snapshot.executionGraph.mermaid.includes("flowchart"));
  });

  it("generates execution-os artifacts exclusively via UAG with no app code", () => {
    const pkgs = buildPackages();
    const result = generateExecutionOs({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      buildPlan: pkgs.buildPlan,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: pkgs.githubPackage,
      orchestrator: null,
      controlCenter: null,
      knowledgeGraph: null,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "execution-os/README.md",
      "execution-os/supervisor.md",
      "execution-os/workers.md",
      "execution-os/bus.md",
      "execution-os/recovery.md",
      "execution-os/timeline.md",
      "execution-os/audit.md",
      "execution-os/execution-os.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);

    const session = createExecutionOsSession({
      id: "eos-1",
      version: 1,
      inputs: {
        projectId: "p1",
        startupName: "Acme",
        projectSpecification: pkgs.projectSpecification,
        buildPlan: pkgs.buildPlan,
        cursorPackage: pkgs.cursorPackage,
        claudePackage: pkgs.claudePackage,
        githubPackage: pkgs.githubPackage,
        orchestrator: null,
        controlCenter: null,
        knowledgeGraph: null,
        uagSessionId: "uag",
        uagSessionVersion: 1,
      },
    });
    assert.equal(session.version, 1);
    assert.ok(session.snapshot.auditTrail.length >= 1);
  });
});
