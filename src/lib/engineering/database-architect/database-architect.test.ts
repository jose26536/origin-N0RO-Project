import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeDatabaseSignals,
  buildDatabaseArchitectureDecision,
  scoreDatabases,
  validateDatabaseArchitecture,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { BackendArchitectureDecision } from "../backend-architect/types";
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
): BackendArchitectureDecision {
  return {
    id: "bad-1",
    sessionId: "sess-1",
    architect: "backend",
    status,
    framework,
    frameworkComparison: [],
    api: {
      primary: "REST",
      style: "REST",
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
    decision: `${framework} · REST`,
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

describe("database architect engine", () => {
  it("requires approved software and backend decisions", () => {
    assert.throws(() =>
      buildDatabaseArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "draft"),
        backendArchitecture: ba("NestJS", "approved"),
        previous: null,
      }),
    );
    assert.throws(() =>
      buildDatabaseArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "approved"),
        backendArchitecture: ba("NestJS", "draft"),
        previous: null,
      }),
    );
  });

  it("recommends a relational database for modular domains with relationships", () => {
    const decision = buildDatabaseArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith", "Hexagonal"]),
      backendArchitecture: ba("NestJS"),
      previous: null,
    });
    assert.equal(decision.architect, "database");
    assert.equal(decision.databaseComparison.length, 8);
    assert.equal(decision.database, decision.databaseComparison[0].database);
    assert.ok(
      ["PostgreSQL", "MySQL", "MariaDB", "CockroachDB"].includes(
        decision.database,
      ),
    );
    assert.ok(decision.orm.choice);
    assert.ok(decision.cache.choice);
    assert.ok(decision.search.choice);
    assert.ok(decision.indexStrategy.indexes.includes("Primary Keys"));
    assert.ok(
      decision.dependencies.some((d) => d.startsWith("backend-architecture:")),
    );
  });

  it("scores distributed databases higher for geo + microservices", () => {
    const signals = analyzeDatabaseSignals({
      domainModel: dm({
        relationships: Array.from({ length: 2 }, (_, i) => ({
          id: `REL-${i}`,
          type: "one_to_many" as const,
          fromEntityId: "ENT-001",
          toEntityId: "ENT-002",
          label: "r",
          relatedRequirements: [],
          relatedUseCases: [],
        })),
      }),
      requirements: {
        ...reqs(),
        nonFunctional: [
          {
            id: "NFR-1",
            category: "Scalability",
            title: "Multi-region geo distribution",
            description: "Serve global regions",
            metric: "rpo",
            target: "multi-region",
            measurableTarget: "3 regions",
            measurementMethod: "ops",
            priority: "P0",
            risk: "high",
            riskFactors: [],
            validationMethod: "test",
            owner: "ops",
            monitoringStrategy: "metrics",
            status: "proposed",
            sources: [],
          },
        ],
        functional: [
          {
            ...reqs().functional[0],
            title: "Global workspace",
            description: "multi-region tenant access",
          },
        ],
      },
      useCases: ucs(),
      softwareArchitecture: sa(["Microservices", "Event Driven"]),
      backendArchitecture: ba("Spring Boot"),
    });
    assert.equal(signals.geoHint, true);
    assert.equal(signals.prefersMicroservices, true);
    const ranked = scoreDatabases(signals);
    const cockroach = ranked.find((r) => r.database === "CockroachDB")!.total;
    const sqlite = ranked.find((r) => r.database === "SQLite")!.total;
    assert.ok(cockroach > sqlite);
  });

  it("flags SQLite against microservice scalability", () => {
    const signals = analyzeDatabaseSignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Microservices"]),
      backendArchitecture: ba("NestJS"),
    });
    const comparison = scoreDatabases(signals);
    const issues = validateDatabaseArchitecture({
      database: "SQLite",
      comparison,
      signals: { ...signals, prefersMicroservices: true, nfrScalabilityCount: 2 },
      orm: "Prisma",
      indexCount: 3,
      cache: "Redis",
      search: "None",
    });
    assert.ok(issues.some((i) => i.type === "scalability_bottleneck"));
  });

  it("is deterministic and never emits SQL/Prisma schema artifacts", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith", "CQRS"]),
      backendArchitecture: ba("NestJS"),
      previous: null,
    };
    const a = buildDatabaseArchitectureDecision(input);
    const b = buildDatabaseArchitectureDecision(input);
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
    assert.equal(raw.includes("create table"), false);
    assert.equal(raw.includes("model user {"), false);
    assert.equal(raw.includes("migration.sql"), false);
    assert.ok(!("tables" in a));
    assert.ok(!("prismaSchema" in a));
  });
});
