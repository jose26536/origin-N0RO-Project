import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeApiSignals,
  buildApiArchitectureDecision,
  scoreApiStyles,
  validateApiArchitecture,
  API_STYLES,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";

function sa(
  patterns: SoftwareArchitectureDecision["decision"],
  status: SoftwareArchitectureDecision["status"] = "approved",
): SoftwareArchitectureDecision {
  return {
    id: "sad-1",
    sessionId: "sess-1",
    architect: "software",
    status,
    decision: patterns,
    rationale: "f",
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
      risk: 20,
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
      useCaseCount: 2,
      businessRuleCount: 1,
      eventCount: 2,
      commandCount: 2,
      queryCount: 2,
      relationshipCount: 3,
      moduleCount: 1,
      nfrScalabilityCount: 0,
      nfrPerformanceCount: 0,
      highPriorityFrCount: 1,
      coveragePercent: 100,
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

function ba(
  framework: BackendArchitectureDecision["framework"] = "NestJS",
  status: BackendArchitectureDecision["status"] = "approved",
  apiStyle: BackendArchitectureDecision["api"]["style"] = "REST",
): BackendArchitectureDecision {
  return {
    id: "bad-1",
    sessionId: "sess-1",
    architect: "backend",
    status,
    framework,
    frameworkComparison: [],
    api: {
      primary: apiStyle,
      style: apiStyle,
      alternatives: [],
      rationale: "f",
    },
    authentication: {
      primary: "JWT",
      strategies: ["JWT"],
      alternatives: [],
      rationale: "f",
    },
    authorization: {
      primary: "RBAC",
      models: ["RBAC"],
      alternatives: [],
      rationale: "f",
    },
    validation: { primary: "DTO", alternatives: [], rationale: "f" },
    jobs: {
      primary: "Cron",
      systems: ["Cron"],
      alternatives: [],
      rationale: "f",
    },
    storage: {
      primary: "Local",
      options: ["Local"],
      alternatives: [],
      rationale: "f",
    },
    realtime: {
      primary: "Polling",
      options: ["Polling"],
      alternatives: [],
      rationale: "f",
    },
    aiServices: {
      primary: "External provider",
      options: ["External provider"],
      alternatives: [],
      rationale: "f",
    },
    security: {
      primary: "Rate limit",
      controls: ["Rate limit"],
      alternatives: [],
      rationale: "f",
    },
    decision: `${framework} · ${apiStyle}`,
    rationale: "f",
    alternatives: [],
    pros: [],
    cons: [],
    riskScore: 20,
    confidence: 80,
    migrationPath: [],
    evidence: [],
    dependencies: [],
    blockingIssues: [],
    reviewNotes: [],
    groundedDomainObjects: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    relatedContexts: ["Core"],
    signals: {
      entityCount: 4,
      boundedContextCount: 2,
      useCaseCount: 2,
      eventCount: 2,
      commandCount: 2,
      queryCount: 2,
      businessRuleCount: 1,
      nfrSecurityCount: 0,
      nfrPerformanceCount: 0,
      nfrScalabilityCount: 0,
      authRequirementCount: 1,
      fileRequirementCount: 0,
      realtimeRequirementCount: 0,
      aiRequirementCount: 0,
      backgroundJobHint: false,
      multiTenantHint: false,
      softwarePatterns: ["Modular Monolith"],
      prefersMicroservices: false,
      prefersCqrs: false,
      prefersEventDriven: false,
      prefersDddStyle: true,
      relatedRequirements: ["FR-001"],
      relatedUseCases: ["UC-001"],
      relatedContexts: ["Core"],
    },
    architectureValidation: [],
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

function dad(
  status: DatabaseArchitectureDecision["status"] = "approved",
): DatabaseArchitectureDecision {
  return {
    id: "dad-1",
    sessionId: "sess-1",
    architect: "database",
    status,
    database: "PostgreSQL",
    databaseComparison: [],
    orm: {
      primary: "Prisma",
      choice: "Prisma",
      alternatives: [],
      rationale: "f",
    },
    cache: {
      primary: "Redis",
      choice: "Redis",
      alternatives: [],
      rationale: "f",
    },
    search: {
      primary: "None",
      choice: "None",
      alternatives: [],
      rationale: "f",
    },
    dataStrategy: {
      primary: "Transactional",
      tactics: ["ACID"],
      alternatives: [],
      rationale: "f",
    },
    indexStrategy: {
      primary: "Selective",
      indexes: ["Primary Keys"],
      alternatives: [],
      rationale: "f",
    },
    storageStrategy: {
      primary: "Hot",
      alternatives: [],
      rationale: "f",
    },
    migrationStrategy: {
      primary: "Expand-contract",
      alternatives: [],
      rationale: "f",
    },
    decision: "PostgreSQL · Prisma",
    rationale: "f",
    alternatives: [],
    riskAnalysis: [],
    confidence: 80,
    riskScore: 20,
    evidence: [],
    dependencies: [],
    reviewNotes: [],
    groundedDomainObjects: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    relatedContexts: ["Core"],
    signals: {
      entityCount: 4,
      relationshipCount: 3,
      aggregateCount: 1,
      boundedContextCount: 2,
      useCaseCount: 2,
      eventCount: 2,
      queryCount: 2,
      commandCount: 2,
      businessRuleCount: 1,
      nfrScalabilityCount: 0,
      nfrPerformanceCount: 0,
      nfrAnalyticsCount: 0,
      searchRequirementCount: 0,
      multiTenantHint: false,
      geoHint: false,
      prefersMicroservices: false,
      prefersCqrs: false,
      prefersEventDriven: false,
      prefersEventSourcing: false,
      backendFramework: "NestJS",
      relatedRequirements: ["FR-001"],
      relatedUseCases: ["UC-001"],
      relatedContexts: ["Core"],
      softwarePatterns: ["Modular Monolith"],
    },
    architectureValidation: [],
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
        description: "u",
        purpose: "p",
        owner: "Domain",
        kind: "aggregate_root",
        fields: [],
        validationRules: [],
        relationshipIds: ["REL-001"],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        boundedContextId: "CTX-001",
      },
      {
        id: "ENT-002",
        name: "Project",
        description: "p",
        purpose: "p",
        owner: "Domain",
        kind: "aggregate_root",
        fields: [],
        validationRules: [],
        relationshipIds: ["REL-001"],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        boundedContextId: "CTX-001",
      },
    ],
    relationships: [
      {
        id: "REL-001",
        type: "one_to_many",
        fromEntityId: "ENT-001",
        toEntityId: "ENT-002",
        label: "owns",
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
      },
    ],
    businessRules: [],
    events: [],
    commands: [],
    queries: [],
    boundedContexts: [
      {
        id: "CTX-001",
        name: "Core",
        description: "c",
        entityIds: ["ENT-001", "ENT-002"],
        useCaseIds: ["UC-001"],
      },
    ],
    contextMap: [],
    modules: [],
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
      summary: "f",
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
        title: "Create Project",
        description: "create project",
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
    traceability: {
      rows: [],
      completeCount: 0,
      defectCount: 0,
      coveragePercent: 0,
    },
    intelligence: null,
    history: [],
    diff: {
      fromVersion: null,
      toVersion: 1,
      summary: "f",
      addedRequirementIds: [],
      removedRequirementIds: [],
      changedRequirementIds: [],
    },
    comments: [],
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
        name: "Create Project",
        description: "create",
        primaryActor: "User",
        secondaryActors: [],
        goal: "g",
        businessValue: "High",
        trigger: "t",
        preconditions: [],
        mainSuccessFlow: ["a"],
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

describe("api architect engine", () => {
  it("requires approved software, backend, and database decisions", () => {
    assert.throws(() =>
      buildApiArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "draft"),
        backendArchitecture: ba("NestJS", "approved"),
        databaseArchitecture: dad("approved"),
        previous: null,
      }),
    );
    assert.throws(() =>
      buildApiArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "approved"),
        backendArchitecture: ba("NestJS", "draft"),
        databaseArchitecture: dad("approved"),
        previous: null,
      }),
    );
    assert.throws(() =>
      buildApiArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "approved"),
        backendArchitecture: ba("NestJS", "approved"),
        databaseArchitecture: dad("draft"),
        previous: null,
      }),
    );
  });

  it("produces ranked API styles with explainable scores", () => {
    const decision = buildApiArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith", "Hexagonal"]),
      backendArchitecture: ba("NestJS"),
      databaseArchitecture: dad(),
      previous: null,
    });
    assert.equal(decision.architect, "api");
    assert.equal(decision.styleComparison.length, API_STYLES.length);
    assert.equal(decision.apiStyle, decision.styleComparison[0].style);
    assert.ok(decision.versioning.strategy);
    assert.ok(decision.pagination.strategy);
    assert.ok(decision.resources.practices.length > 0);
    assert.ok(decision.responses.standards.length > 0);
    assert.ok(decision.security.controls.length > 0);
    assert.ok(decision.performance.tactics.length > 0);
    assert.ok(decision.documentation.formats.length > 0);
    assert.ok(decision.events.channels.length > 0);
    assert.ok(decision.confidence >= 0 && decision.confidence <= 100);
    assert.ok(
      decision.dependencies.some((d) => d.startsWith("database-architecture:")),
    );
  });

  it("scores WebSocket higher when realtime signals dominate", () => {
    const base = {
      domainModel: dm(),
      useCases: ucs(),
      softwareArchitecture: sa(["Event Driven"]),
      databaseArchitecture: dad(),
    };
    const quiet = analyzeApiSignals({
      ...base,
      requirements: reqs(),
      backendArchitecture: ba("NestJS", "approved", "REST"),
    });
    const live = analyzeApiSignals({
      ...base,
      requirements: {
        ...reqs(),
        functional: [
          {
            ...reqs().functional[0],
            id: "FR-001",
            title: "Live collaboration",
            description: "realtime websocket presence feed",
          },
          {
            ...reqs().functional[0],
            id: "FR-002",
            title: "Streaming notifications",
            description: "live stream of realtime alerts",
          },
        ],
      },
      backendArchitecture: {
        ...ba("NestJS", "approved", "REST"),
        realtime: {
          primary: "WebSockets",
          options: ["WebSockets"],
          alternatives: [],
          rationale: "f",
        },
      },
    });
    assert.ok(live.realtimeRequirementCount >= 2);
    assert.equal(live.backendRealtime, "WebSockets");
    const quietWs = scoreApiStyles(quiet).find(
      (r) => r.style === "WebSocket APIs",
    )!.total;
    const liveWs = scoreApiStyles(live).find(
      (r) => r.style === "WebSocket APIs",
    )!.total;
    assert.ok(liveWs > quietWs);
  });

  it("flags security gaps and missing versioning", () => {
    const signals = analyzeApiSignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
    });
    const comparison = scoreApiStyles(signals);
    const issues = validateApiArchitecture({
      style: comparison[0].style,
      comparison,
      signals: { ...signals, authRequirementCount: 2 },
      versioning: "URI Versioning",
      pagination: "Offset",
      securityControls: [],
      resourcePractices: ["Resource naming"],
    });
    assert.ok(issues.some((i) => i.type === "security_gap"));
  });

  it("is deterministic and never emits endpoints, OpenAPI, or controllers", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith", "CQRS"]),
      backendArchitecture: ba("NestJS"),
      databaseArchitecture: dad(),
      previous: null,
    };
    const a = buildApiArchitectureDecision(input);
    const b = buildApiArchitectureDecision(input);
    const strip = (d: typeof a) => ({
      ...d,
      id: "",
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
    });
    assert.deepEqual(strip(a), strip(b));
    const raw = JSON.stringify(a).toLowerCase();
    assert.equal(raw.includes("openapi.yaml"), false);
    assert.equal(raw.includes("paths:"), false);
    assert.equal(raw.includes("@controller"), false);
    assert.equal(raw.includes("export class"), false);
    assert.ok(!("endpoints" in a));
    assert.ok(!("controllers" in a));
    assert.ok(!("openapi" in a));
    assert.ok(!("graphqlSchema" in a));
  });
});
