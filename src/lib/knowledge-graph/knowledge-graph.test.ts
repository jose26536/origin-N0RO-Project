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
  assembleKnowledgeGraph,
  classifyBlock,
  createKnowledgeGraphSession,
  detectDuplicates,
  emptyMemoryStore,
  generateKnowledgeGraph,
  mergeIntoMemory,
  searchKnowledge,
  type GlobalMemoryStore,
  type KnowledgeNode,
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

function buildSpec(projectId: string, startupName: string) {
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
    id: `req-${projectId}`,
    projectId,
    startupName,
    version: 1,
    status: "approved",
    functional,
  } as unknown as RequirementsPackagePayload;
  const ucPkg = {
    id: `uc-${projectId}`,
    projectId,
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
    id: `dm-${projectId}`,
    projectId,
    version: 1,
    requirements,
    useCases: ucPkg,
    previous: null,
  });
  const engineeringSession = {
    id: `e-${projectId}`,
    version: 1,
    status: "approved",
    softwareArchitecture: {
      id: "sa",
      decision: ["Hexagonal Architecture"],
      rationale: "ports and adapters",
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
    projectId,
    startupName,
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
    id: `pas-${projectId}`,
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
    id: `cps-${projectId}`,
    version: 1,
    inputs: {
      projectId,
      startupName,
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  const claudePackage = createClaudePackageSession({
    id: `cl-${projectId}`,
    version: 1,
    inputs: {
      projectId,
      startupName,
      projectSpecification,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    },
  });
  return {
    projectSpecification,
    engineeringSession,
    cursorPackage,
    claudePackage,
  };
}

function node(
  partial: Partial<KnowledgeNode> & Pick<KnowledgeNode, "id" | "kind" | "label">,
): KnowledgeNode {
  return {
    projectId: null,
    projectName: null,
    refs: [],
    tags: [],
    successScore: null,
    metadata: {},
    createdAt: "t",
    updatedAt: "t",
    ...partial,
  };
}

describe("ai memory & knowledge graph", () => {
  it("classifies reusable knowledge blocks", () => {
    assert.equal(classifyBlock("JWT Authentication"), "Authentication");
    assert.equal(classifyBlock("Stripe Payments"), "Payments");
    assert.equal(classifyBlock("Email Notifications"), "Notifications");
    assert.equal(classifyBlock("User Profiles"), "Users");
    assert.equal(classifyBlock("Weird Widget"), "Other");
  });

  it("merges cross-project memory and detects duplicates", () => {
    const store: GlobalMemoryStore = emptyMemoryStore();
    const a = mergeIntoMemory(store, {
      nodes: [
        node({
          id: "mod:alpha:auth",
          kind: "module",
          label: "Authentication",
          projectId: "alpha",
          projectName: "Project Alpha",
          tags: ["authentication", "backend", "auth"],
          metadata: { category: "Authentication", layer: "backend" },
        }),
      ],
      edges: [],
    });
    const b = mergeIntoMemory(a, {
      nodes: [
        node({
          id: "mod:beta:auth",
          kind: "module",
          label: "Authentication",
          projectId: "beta",
          projectName: "Project Beta",
          tags: ["authentication", "backend", "auth"],
          metadata: { category: "Authentication", layer: "backend" },
        }),
      ],
      edges: [],
    });
    assert.equal(b.version, 2);
    assert.equal(b.nodes.length, 2);
    const dups = detectDuplicates({ store: b, currentProjectId: "beta" });
    assert.ok(dups.length >= 1);
    assert.match(dups[0]!.suggestion, /Reuse/);
  });

  it("assembles patterns, blocks, architecture library, and experience hints", () => {
    const pkgs = buildSpec("p1", "Acme");
    const prior: GlobalMemoryStore = mergeIntoMemory(emptyMemoryStore(), {
      nodes: [
        node({
          id: "arch:prior:hex",
          kind: "architecture_decision",
          label: "Hexagonal Architecture",
          projectId: "prior",
          projectName: "Prior Co",
          tags: ["architecture", "hexagonal"],
          successScore: 95,
        }),
        node({
          id: "cursor-err:prior:1",
          kind: "cursor_mistake",
          label: "failed because missing Repository layer",
          projectId: "prior",
          projectName: "Prior Co",
          tags: ["cursor", "mistake"],
          successScore: 0,
        }),
        node({
          id: "mod:prior:pay",
          kind: "module",
          label: "Payments",
          projectId: "prior",
          projectName: "Prior Co",
          tags: ["payments", "stripe", "jwt"],
          metadata: { category: "Payments", layer: "backend" },
        }),
      ],
      edges: [],
    });

    const { snapshot, nextMemory } = assembleKnowledgeGraph({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      engineeringSession: pkgs.engineeringSession,
      cursorPackage: {
        ...pkgs.cursorPackage,
        history: [
          {
            id: "h1",
            action: "fail",
            note: "Cursor failed — missing Repository layer",
            createdAt: "t",
          },
        ],
      },
      claudePackage: pkgs.claudePackage,
      githubPackage: null,
      controlCenter: null,
      orchestrator: null,
      globalMemory: prior,
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    assert.ok(snapshot.stats.nodeCount >= 2);
    assert.ok(snapshot.patterns.some((p) => /Hexagonal/i.test(p.name)));
    assert.ok(snapshot.architectureLibrary.length >= 1);
    assert.ok(
      snapshot.architectureLibrary.some((a) => a.recommendation.includes("Recommend reuse")),
    );
    assert.ok(snapshot.reusableBlocks.length >= 1);
    assert.ok(snapshot.experienceHints.some((h) => /Repository/i.test(h.prevention)));
    assert.ok(snapshot.engineeringGraph.mermaid.includes("flowchart"));
    assert.ok(nextMemory.version > prior.version);
    assert.ok(searchKnowledge(nextMemory, "hexagonal").length >= 1);
  });

  it("generates knowledge graph artifacts exclusively via UAG", () => {
    const pkgs = buildSpec("p1", "Acme");
    const result = generateKnowledgeGraph({
      projectId: "p1",
      startupName: "Acme",
      projectSpecification: pkgs.projectSpecification,
      engineeringSession: pkgs.engineeringSession,
      cursorPackage: pkgs.cursorPackage,
      claudePackage: pkgs.claudePackage,
      githubPackage: null,
      controlCenter: null,
      orchestrator: null,
      globalMemory: emptyMemoryStore(),
      uagSessionId: "uag",
      uagSessionVersion: 1,
    });

    const paths = result.package.artifacts.map((a) => a.metadata.path);
    for (const required of [
      "knowledge-graph/README.md",
      "knowledge-graph/patterns.md",
      "knowledge-graph/reusable-modules.md",
      "knowledge-graph/ai-memory.md",
      "knowledge-graph/architecture-library.md",
      "knowledge-graph/decision-library.md",
      "knowledge-graph/engineering-graph.md",
      "knowledge-graph/insights.md",
      "knowledge-graph/knowledge-graph.json",
    ]) {
      assert.ok(paths.includes(required), `missing ${required}`);
    }
    const blob = result.package.artifacts.map((a) => a.content ?? "").join("\n");
    assert.equal(/useState\s*\(/.test(blob), false);
    assert.equal(/CREATE\s+TABLE/i.test(blob), false);

    const { session, nextMemory } = createKnowledgeGraphSession({
      id: "kg-1",
      version: 1,
      inputs: {
        projectId: "p1",
        startupName: "Acme",
        projectSpecification: pkgs.projectSpecification,
        engineeringSession: pkgs.engineeringSession,
        cursorPackage: pkgs.cursorPackage,
        claudePackage: pkgs.claudePackage,
        githubPackage: null,
        controlCenter: null,
        orchestrator: null,
        globalMemory: emptyMemoryStore(),
        uagSessionId: "uag",
        uagSessionVersion: 1,
      },
    });
    assert.equal(session.version, 1);
    assert.ok(session.snapshot.stats.nodeCount >= 1);
    assert.ok(nextMemory.version >= 1);
  });
});
