import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeBackendSignals,
  buildBackendArchitectureDecision,
  scoreFrameworks,
  validateBackendArchitecture,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { SoftwareArchitectureDecision } from "../software-architect/types";

function approvedSa(
  patterns: SoftwareArchitectureDecision["decision"],
): SoftwareArchitectureDecision {
  return {
    id: "sad-1",
    sessionId: "sess-1",
    architect: "software",
    status: "approved",
    decision: patterns,
    rationale: "fixture",
    optionsConsidered: [],
    pros: [],
    cons: [],
    confidence: 80,
    evidence: [],
    groundedDomainObjects: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    relatedContexts: ["Core"],
    scores: {
      confidence: 80,
      risk: 30,
      scalability: 60,
      complexity: 40,
      maintainability: 70,
    },
    migrationPath: [],
    futureEvolution: [],
    tradeoffs: [],
    signals: {
      entityCount: 4,
      aggregateCount: 1,
      boundedContextCount: 2,
      useCaseCount: 3,
      businessRuleCount: 2,
      eventCount: 2,
      commandCount: 3,
      queryCount: 2,
      relationshipCount: 3,
      moduleCount: 2,
      nfrScalabilityCount: 0,
      nfrPerformanceCount: 0,
      highPriorityFrCount: 1,
      coveragePercent: 90,
      contextNames: ["Core"],
      entityIds: ["ENT-001"],
      requirementIds: ["FR-001"],
      useCaseIds: ["UC-001"],
    },
    validation: [],
    sources: [],
    comments: [],
    history: [],
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    supersedes: null,
  };
}

function dm(
  partial: Partial<DomainModelPackagePayload> = {},
): DomainModelPackagePayload {
  return {
    id: "dm-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    requirementsPackageId: "req-1",
    requirementsPackageVersion: 1,
    useCasesPackageId: "uc-1",
    useCasesPackageVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    entities: [
      {
        id: "ENT-001",
        name: "User",
        description: "user",
        purpose: "identity",
        owner: "Domain",
        kind: "aggregate_root",
        fields: [],
        validationRules: [],
        relationshipIds: [],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        boundedContextId: "CTX-001",
      },
    ],
    relationships: [],
    businessRules: [],
    events: [
      {
        id: "EVT-001",
        name: "UserRegistered",
        description: "x",
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        relatedEntityIds: ["ENT-001"],
      },
    ],
    commands: [
      {
        id: "CMD-001",
        name: "RegisterUser",
        description: "x",
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        relatedEntityIds: ["ENT-001"],
      },
    ],
    queries: [
      {
        id: "QRY-001",
        name: "GetUser",
        description: "x",
        readModel: "UserView",
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        relatedEntityIds: ["ENT-001"],
      },
    ],
    boundedContexts: [
      {
        id: "CTX-001",
        name: "Auth",
        description: "auth",
        entityIds: ["ENT-001"],
        useCaseIds: ["UC-001"],
      },
    ],
    contextMap: [],
    modules: [
      {
        id: "MOD-001",
        name: "Auth Module",
        boundedContextId: "CTX-001",
        entityIds: ["ENT-001"],
      },
    ],
    erDiagramMermaid: "erDiagram",
    validation: [],
    coverage: {
      requirementsWithEntities: ["FR-001"],
      requirementsWithoutEntities: [],
      useCasesWithEntities: ["UC-001"],
      useCasesWithoutEntities: [],
      coveragePercent: 100,
    },
    history: [],
    diff: {
      fromVersion: null,
      toVersion: 1,
      summary: "fixture",
      addedEntityIds: [],
      removedEntityIds: [],
      changedEntityIds: [],
    },
    comments: [],
    ...partial,
  };
}

function reqs(): RequirementsPackagePayload {
  return {
    id: "req-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    blueprintVersion: "1",
    intelligenceVersion: "1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    functional: [
      {
        id: "FR-001",
        title: "User Login",
        description: "Authenticate users with credentials",
        businessValue: "High",
        priority: "P0",
        complexity: "medium",
        complexityFactors: [],
        risk: "low",
        riskFactors: [],
        dependencies: [],
        actors: ["User"],
        triggers: [],
        preconditions: [],
        postconditions: [],
        acceptanceCriteria: [],
        estimatedStoryPoints: 3,
        estimatedDevelopmentTime: "2d",
        testabilityScore: { value: 70, factors: [] },
        status: "proposed",
        sources: [],
      },
    ],
    nonFunctional: [],
    businessConstraints: [],
    technicalConstraints: [],
    assumptions: [],
    dependencies: [],
    acceptance: [],
    risks: [],
    sourceInventory: [],
    traceability: { rows: [], completeCount: 0, defectCount: 0, coveragePercent: 0 },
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
  } as RequirementsPackagePayload;
}

function ucs(): UseCasesPackagePayload {
  return {
    id: "uc-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved",
    requirementsPackageId: "req-1",
    requirementsPackageVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    useCases: [
      {
        id: "UC-001",
        name: "Login",
        description: "Authenticate",
        primaryActor: "User",
        secondaryActors: [],
        goal: "Access",
        businessValue: "High",
        trigger: "Open",
        preconditions: [],
        mainSuccessFlow: ["Login"],
        alternativeFlows: [],
        exceptions: [],
        postConditions: [],
        businessRules: [],
        dependencies: [],
        acceptanceCriteria: [],
        relatedRequirements: ["FR-001"],
        priority: "P0",
        complexity: "medium",
        estimatedStoryPoints: 3,
      },
    ],
    systemFlows: [],
    journey: { roles: [], nodes: [], edges: [] },
    stateMachines: [],
    permissions: [],
    sequences: [],
    coverage: {
      coveredRequirementIds: ["FR-001"],
      uncoveredRequirementIds: [],
      coveragePercent: 100,
    },
    validation: [],
    history: [],
    diff: {
      fromVersion: null,
      toVersion: 1,
      summary: "f",
      addedUseCaseIds: [],
      removedUseCaseIds: [],
      changedUseCaseIds: [],
    },
    comments: [],
  };
}

describe("backend architect engine", () => {
  it("requires approved software architecture", () => {
    const draft = approvedSa(["Modular Monolith", "Hexagonal"]);
    draft.status = "draft";
    assert.throws(() =>
      buildBackendArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: draft,
        previous: null,
      }),
    );
  });

  it("scores frameworks and picks a winner for modular DDD style", () => {
    const decision = buildBackendArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: approvedSa(["Modular Monolith", "Hexagonal"]),
      previous: null,
    });
    assert.equal(decision.architect, "backend");
    assert.ok(decision.frameworkComparison.length === 7);
    assert.equal(decision.framework, decision.frameworkComparison[0].framework);
    assert.ok(
      ["NestJS", "ASP.NET Core", "Spring Boot", "FastAPI", "Laravel"].includes(
        decision.framework,
      ),
    );
    assert.ok(decision.api.style);
    assert.ok(decision.authentication.strategies.length >= 1);
    assert.ok(decision.evidence.length >= 3);
    assert.ok(decision.dependencies.some((d) => d.startsWith("software-architecture:")));
  });

  it("weights microservice-ready frameworks higher for microservice SA", () => {
    const signals = analyzeBackendSignals({
      domainModel: dm({
        boundedContexts: Array.from({ length: 6 }, (_, i) => ({
          id: `CTX-${i + 1}`,
          name: `C${i + 1}`,
          description: "c",
          entityIds: ["ENT-001"],
          useCaseIds: ["UC-001"],
        })),
        events: Array.from({ length: 10 }, (_, i) => ({
          id: `EVT-${i + 1}`,
          name: `E${i + 1}`,
          description: "e",
          relatedRequirements: ["FR-001"],
          relatedUseCases: ["UC-001"],
          relatedEntityIds: ["ENT-001"],
        })),
      }),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: approvedSa(["Microservices", "Event Driven", "CQRS"]),
    });
    const ranked = scoreFrameworks(signals);
    const nest = ranked.find((r) => r.framework === "NestJS")!.total;
    const laravel = ranked.find((r) => r.framework === "Laravel")!.total;
    assert.ok(nest > laravel);
  });

  it("flags security weakness when auth is required but empty", () => {
    const signals = analyzeBackendSignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: approvedSa(["Modular Monolith"]),
    });
    const comparison = scoreFrameworks(signals);
    const issues = validateBackendArchitecture({
      framework: comparison[0].framework,
      comparison,
      signals: { ...signals, authRequirementCount: 2, nfrSecurityCount: 1 },
      apiStyle: "REST",
      authStrategies: [],
      jobSystems: ["Cron"],
      securityControls: ["Helmet"],
    });
    assert.ok(issues.some((i) => i.type === "security_weakness"));
  });

  it("is deterministic for identical approved inputs", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: approvedSa(["Modular Monolith", "CQRS", "Hexagonal"]),
      previous: null,
    };
    const a = buildBackendArchitectureDecision(input);
    const b = buildBackendArchitectureDecision(input);
    const strip = (d: typeof a) => ({
      ...d,
      id: "",
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
    });
    assert.deepEqual(strip(a), strip(b));
  });

  it("never emits implementation artifacts in the decision payload", () => {
    const decision = buildBackendArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: approvedSa(["Modular Monolith"]),
      previous: null,
    });
    const raw = JSON.stringify(decision).toLowerCase();
    assert.equal(raw.includes("create table"), false);
    assert.equal(raw.includes("@controller"), false);
    assert.equal(raw.includes("repository pattern code"), false);
    assert.ok(!("controllers" in decision));
    assert.ok(!("sql" in decision));
  });
});
