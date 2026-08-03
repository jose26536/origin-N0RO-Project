import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeSecuritySignals,
  buildSecurityArchitectureDecision,
  scoreAuthStrategies,
  validateSecurityArchitecture,
  AUTH_STRATEGIES,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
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
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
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
      practices: ["Resource naming", "Pagination"],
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
      primary: "JWT, Rate Limiting",
      controls: ["JWT", "Rate Limiting", "Replay Protection"],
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
    decision: "REST · URI Versioning · Offset",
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
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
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

function reqs(extraTitle = "Create Project"): RequirementsPackagePayload {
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
        title: extraTitle,
        description: "user login auth jwt oauth",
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
        name: "Sign in",
        description: "login auth",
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

describe("security architect engine", () => {
  it("requires approved software, backend, database, and api decisions", () => {
    assert.throws(() =>
      buildSecurityArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "draft"),
        backendArchitecture: ba("approved"),
        databaseArchitecture: dad("approved"),
        apiArchitecture: aad("approved"),
        previous: null,
      }),
    );
    assert.throws(() =>
      buildSecurityArchitectureDecision({
        sessionId: "sess-1",
        domainModel: dm(),
        requirements: reqs(),
        useCases: ucs(),
        softwareArchitecture: sa(["Modular Monolith"], "approved"),
        backendArchitecture: ba("approved"),
        databaseArchitecture: dad("approved"),
        apiArchitecture: aad("draft"),
        previous: null,
      }),
    );
  });

  it("produces ranked auth strategies and full security slices", () => {
    const decision = buildSecurityArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      previous: null,
    });
    assert.equal(decision.architect, "security");
    assert.equal(decision.authentication.comparison.length, AUTH_STRATEGIES.length);
    assert.equal(
      decision.authentication.strategy,
      decision.authentication.comparison[0].strategy,
    );
    assert.ok(decision.authorization.models.includes("RBAC"));
    assert.ok(decision.encryption.controls.includes("At Rest"));
    assert.ok(decision.encryption.controls.includes("In Transit"));
    assert.ok(decision.apiSecurity.controls.includes("Rate Limiting"));
    assert.ok(decision.compliance.frameworks.length > 0);
    assert.ok(decision.threatModel.findings.length > 0);
    assert.ok(decision.confidence >= 0 && decision.confidence <= 100);
    assert.ok(
      decision.dependencies.some((d) => d.startsWith("api-architecture:")),
    );
  });

  it("raises OIDC/OAuth scores under compliance pressure", () => {
    const quiet = analyzeSecuritySignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
    });
    const regulated = analyzeSecuritySignals({
      domainModel: dm(),
      requirements: {
        ...reqs("GDPR privacy personal data email"),
        nonFunctional: [
          {
            id: "NFR-1",
            category: "Security",
            title: "SOC2 trust controls",
            description: "soc2 audit logging and access control",
            metric: "controls",
            target: "soc2",
            measurableTarget: "type2",
            measurementMethod: "audit",
            priority: "P0",
            risk: "high",
            riskFactors: [],
            validationMethod: "review",
            owner: "sec",
            monitoringStrategy: "audit",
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
    });
    assert.ok(regulated.complianceHints.includes("GDPR"));
    assert.ok(regulated.complianceHints.includes("SOC2"));
    const quietOidc = scoreAuthStrategies(quiet).find(
      (r) => r.strategy === "OpenID Connect",
    )!.total;
    const liveOidc = scoreAuthStrategies(regulated).find(
      (r) => r.strategy === "OpenID Connect",
    )!.total;
    assert.ok(liveOidc >= quietOidc);
  });

  it("flags missing audit logs and api security gaps", () => {
    const signals = analyzeSecuritySignals({
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
    });
    const comparison = scoreAuthStrategies(signals);
    const issues = validateSecurityArchitecture({
      strategy: comparison[0].strategy,
      comparison,
      signals: { ...signals, publicApiHint: true, webhookHint: true },
      authzModels: ["RBAC"],
      encryptionControls: ["At Rest", "In Transit"],
      apiSecurityControls: ["CORS"],
      dataProtectionControls: ["Data Retention"],
      secretsPractices: ["Environment Secrets"],
      infrastructureControls: ["Service Isolation"],
      complianceFrameworks: ["SOC2"],
    });
    assert.ok(issues.some((i) => i.type === "missing_audit_logs"));
    assert.ok(issues.some((i) => i.type === "api_security_gap"));
  });

  it("is deterministic and never emits auth/middleware implementation", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm(),
      requirements: reqs(),
      useCases: ucs(),
      softwareArchitecture: sa(["Modular Monolith"]),
      backendArchitecture: ba(),
      databaseArchitecture: dad(),
      apiArchitecture: aad(),
      previous: null,
    };
    const a = buildSecurityArchitectureDecision(input);
    const b = buildSecurityArchitectureDecision(input);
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
    assert.equal(raw.includes("passport.use"), false);
    assert.equal(raw.includes("jsonwebtoken.sign"), false);
    assert.equal(raw.includes("app.use(cors"), false);
    assert.equal(raw.includes("createcipheriv"), false);
    assert.ok(!("middleware" in a));
    assert.ok(!("jwtSecret" in a));
    assert.ok(!("terraform" in a));
  });
});
