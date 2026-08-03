import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzePerformanceSignals,
  buildPerformanceScalabilityDecisions,
  estimateCapacity,
  estimateLatency,
  validatePerformanceArchitecture,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";

const stamp = "2026-01-01T00:00:00.000Z";

function sa(
  patterns: SoftwareArchitectureDecision["decision"] = ["Modular Monolith"],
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    supersedes: null,
  };
}

function ba(
  status: BackendArchitectureDecision["status"] = "approved",
): BackendArchitectureDecision {
  return {
    id: "bad-1",
    sessionId: "sess-1",
    architect: "backend",
    status,
    framework: "NestJS",
    frameworkComparison: [],
    api: { primary: "REST", style: "REST", alternatives: [], rationale: "f" },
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
      primary: "BullMQ",
      systems: ["BullMQ"],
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
    decision: "NestJS · REST",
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
      backgroundJobHint: true,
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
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
    storageStrategy: { primary: "Hot", alternatives: [], rationale: "f" },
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    supersedes: null,
  };
}

function aad(
  status: ApiArchitectureDecision["status"] = "approved",
): ApiArchitectureDecision {
  return {
    id: "aad-1",
    sessionId: "sess-1",
    architect: "api",
    status,
    apiStyle: "REST",
    styleComparison: [],
    versioning: {
      strategy: "URI Versioning",
      primary: "URI Versioning",
      alternatives: [],
      rationale: "f",
    },
    resources: {
      primary: "Resource naming",
      practices: ["Resource naming"],
      alternatives: [],
      rationale: "f",
    },
    pagination: {
      strategy: "Offset",
      primary: "Offset",
      alternatives: [],
      rationale: "f",
    },
    responses: {
      primary: "RFC 9457",
      standards: ["Problem Details (RFC 9457)"],
      alternatives: [],
      rationale: "f",
    },
    security: {
      primary: "JWT",
      controls: ["JWT", "Rate Limiting"],
      alternatives: [],
      rationale: "f",
    },
    performance: {
      primary: "Caching",
      tactics: ["Caching"],
      alternatives: [],
      rationale: "f",
    },
    documentation: {
      primary: "OpenAPI",
      formats: ["OpenAPI"],
      alternatives: [],
      rationale: "f",
    },
    events: {
      primary: "Webhooks",
      channels: ["Webhooks"],
      alternatives: [],
      rationale: "f",
    },
    decision: "REST",
    rationale: "f",
    alternatives: [],
    tradeoffs: [],
    risks: [],
    confidence: 80,
    riskScore: 20,
    evidence: [],
    dependencies: [],
    reviewNotes: [],
    migrationPath: [],
    groundedDomainObjects: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    relatedContexts: ["Core"],
    signals: {
      entityCount: 4,
      relationshipCount: 3,
      useCaseCount: 2,
      queryCount: 2,
      commandCount: 2,
      eventCount: 2,
      boundedContextCount: 2,
      searchRequirementCount: 0,
      realtimeRequirementCount: 0,
      authRequirementCount: 1,
      bulkHint: false,
      listHeavyHint: false,
      webhookHint: true,
      prefersMicroservices: false,
      prefersCqrs: false,
      prefersEventDriven: false,
      backendApiStyle: "REST",
      backendAuthStrategies: ["JWT"],
      backendRealtime: "Polling",
      database: "PostgreSQL",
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    supersedes: null,
  };
}

function sec(
  status: SecurityArchitectureDecision["status"] = "approved",
): SecurityArchitectureDecision {
  return {
    id: "sec-1",
    sessionId: "sess-1",
    architect: "security",
    status,
    authentication: {
      strategy: "JWT",
      comparison: [],
      primary: "JWT",
      alternatives: [],
      rationale: "f",
    },
    authorization: {
      primary: "RBAC",
      models: ["RBAC"],
      alternatives: [],
      rationale: "f",
    },
    identity: {
      primary: "IdP",
      practices: ["Identity Provider Strategy"],
      alternatives: [],
      rationale: "f",
    },
    secrets: {
      primary: "Vault",
      practices: ["Vault", "Key Rotation"],
      alternatives: [],
      rationale: "f",
    },
    encryption: {
      primary: "TLS",
      controls: ["At Rest", "In Transit"],
      alternatives: [],
      rationale: "f",
    },
    apiSecurity: {
      primary: "Rate Limiting",
      controls: ["Rate Limiting"],
      alternatives: [],
      rationale: "f",
    },
    dataProtection: {
      primary: "Audit",
      controls: ["Audit Logging"],
      alternatives: [],
      rationale: "f",
    },
    infrastructure: {
      primary: "Isolation",
      controls: ["Service Isolation"],
      alternatives: [],
      rationale: "f",
    },
    compliance: {
      primary: "SOC2",
      frameworks: ["SOC2"],
      assessment: ["SOC2 baseline"],
      alternatives: [],
      rationale: "f",
    },
    threatModel: {
      primary: "baseline",
      findings: [],
      alternatives: [],
      rationale: "f",
    },
    decision: "JWT · RBAC · SOC2",
    rationale: "f",
    alternatives: [],
    tradeoffs: [],
    risks: [],
    confidence: 80,
    riskScore: 25,
    evidence: [],
    dependencies: [],
    reviewNotes: [],
    migrationPath: [],
    groundedDomainObjects: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    relatedContexts: ["Core"],
    signals: {
      entityCount: 4,
      relationshipCount: 3,
      useCaseCount: 2,
      commandCount: 2,
      queryCount: 2,
      eventCount: 2,
      boundedContextCount: 2,
      authRequirementCount: 1,
      piiRequirementCount: 0,
      paymentRequirementCount: 0,
      healthRequirementCount: 0,
      multiTenantHint: false,
      organizationHint: false,
      m2mHint: false,
      publicApiHint: true,
      webhookHint: true,
      realtimeHint: false,
      complianceHints: ["SOC2"],
      prefersMicroservices: false,
      prefersEventDriven: false,
      backendAuthStrategies: ["JWT"],
      backendAuthzModels: ["RBAC"],
      apiSecurityControls: ["Rate Limiting"],
      apiStyle: "REST",
      database: "PostgreSQL",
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    supersedes: null,
  };
}

function dm(): DomainModelPackagePayload {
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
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
    events: [],
    commands: [],
    queries: [],
    boundedContexts: [
      {
        id: "CTX-001",
        name: "Core",
        description: "c",
        entityIds: ["ENT-001"],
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    functional: [
      {
        id: "FR-001",
        title: "List projects dashboard",
        description: "list catalog feed paginated projects",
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
    createdAt: stamp,
    updatedAt: stamp,
    approvedAt: stamp,
    useCases: [
      {
        id: "UC-001",
        name: "Browse catalog",
        description: "list dashboard",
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

describe("performance & scalability architect engine", () => {
  it("requires all upstream architects approved including security", () => {
    assert.throws(() =>
      buildPerformanceScalabilityDecisions({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "approved"),
        backendArchitecture: ba("approved"),
        databaseArchitecture: dad("approved"),
        apiArchitecture: aad("approved"),
        securityArchitecture: sec("draft"),
        previousPerformance: null,
        previousScalability: null,
      }),
    );
  });

  it("produces paired performance and scalability decisions", () => {
    const { performance, scalability } = buildPerformanceScalabilityDecisions({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      securityArchitecture: sec(),
      previousPerformance: null,
      previousScalability: null,
    });
    assert.equal(performance.architect, "performance");
    assert.equal(scalability.architect, "scalability");
    assert.ok(performance.capacity.requestsPerSecond >= 1);
    assert.ok(performance.latency.apiMs >= 0);
    assert.ok(performance.cache.options.includes("Redis"));
    assert.ok(scalability.queues.options.length > 0);
    assert.ok(scalability.scaling.strategies.includes("Vertical Scaling"));
    assert.ok(performance.cost.monthlyTotal > 0);
    assert.ok(performance.resilience.controls.includes("Timeouts"));
    assert.ok(
      performance.dependencies.some((d) =>
        d.startsWith("security-architecture:"),
      ),
    );
  });

  it("increases capacity under scalability NFRs and microservices", () => {
    const base = analyzePerformanceSignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      securityArchitecture: sec(),
    });
    const scaled = analyzePerformanceSignals({
      domainModel: dm(),
      requirements: {
        ...reqs(),
        nonFunctional: [
          {
            id: "NFR-1",
            category: "Scalability",
            title: "Concurrent capacity",
            description: "support concurrent throughput growth multi-region",
            metric: "rps",
            target: "high",
            measurableTarget: "1k rps",
            measurementMethod: "load",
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
      } as RequirementsPackagePayload,
      useCases: ucs(),
      softwareArchitecture: sa(["Microservices", "Event Driven"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      securityArchitecture: sec(),
    });
    assert.ok(scaled.nfrScalabilityCount >= 1);
    assert.equal(scaled.prefersMicroservices, true);
    assert.ok(
      estimateCapacity(scaled).dailyUsers > estimateCapacity(base).dailyUsers,
    );
  });

  it("flags scaling risks when NFRs lack horizontal strategies", () => {
    const signals = analyzePerformanceSignals({
      domainModel: dm(),
      requirements: {
        ...reqs(),
        nonFunctional: [
          {
            id: "NFR-1",
            category: "Scalability",
            title: "Scale out",
            description: "capacity growth under load",
            metric: "rps",
            target: "high",
            measurableTarget: "500",
            measurementMethod: "load",
            priority: "P0",
            risk: "medium",
            riskFactors: [],
            validationMethod: "test",
            owner: "ops",
            monitoringStrategy: "metrics",
            status: "proposed",
            sources: [],
          },
        ],
      } as RequirementsPackagePayload,
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      securityArchitecture: sec(),
    });
    const capacity = estimateCapacity(signals);
    const latency = estimateLatency(signals);
    const issues = validatePerformanceArchitecture({
      signals: { ...signals, nfrScalabilityCount: 2 },
      capacity,
      latency,
      bottlenecks: [],
      cacheOptions: ["Redis"],
      queueOptions: ["BullMQ"],
      scalingStrategies: ["Vertical Scaling"],
      resilienceControls: ["Timeouts", "Retries"],
    });
    assert.ok(issues.some((i) => i.type === "scaling_risk"));
  });

  it("is deterministic and never emits infra/deploy artifacts", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      securityArchitecture: sec(),
      previousPerformance: null,
      previousScalability: null,
    };
    const a = buildPerformanceScalabilityDecisions(input);
    const b = buildPerformanceScalabilityDecisions(input);
    const strip = <T extends { id: string; createdAt: string; updatedAt: string; history: unknown[]; comments: unknown[] }>(
      d: T,
    ) => ({
      ...d,
      id: "",
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
    });
    assert.deepEqual(strip(a.performance), strip(b.performance));
    assert.deepEqual(strip(a.scalability), strip(b.scalability));
    const raw = JSON.stringify(a).toLowerCase();
    assert.equal(raw.includes("terraform"), false);
    assert.equal(raw.includes("kubernetes"), false);
    assert.equal(raw.includes("docker-compose"), false);
    assert.equal(raw.includes("helm chart"), false);
    assert.ok(!("dockerfile" in a.performance));
    assert.ok(!("k8sManifests" in a.scalability));
  });
});
