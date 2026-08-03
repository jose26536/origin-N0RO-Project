import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCtoReviewDecision,
  buildCrossValidation,
  decideGovernance,
} from "./index";
import { buildSoftwareArchitectureDecision } from "../software-architect";
import { buildBackendArchitectureDecision } from "../backend-architect";
import { buildDatabaseArchitectureDecision } from "../database-architect";
import { buildApiArchitectureDecision } from "../api-architect";
import { buildSecurityArchitectureDecision } from "../security-architect";
import { buildPerformanceScalabilityDecisions } from "../performance-architect";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";

const stamp = "2026-01-01T00:00:00.000Z";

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
        title: "Create Project",
        description: "create project with login auth jwt",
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
        name: "Create Project",
        description: "create with auth",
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

function approvedChain() {
  const domainModel = dm();
  const requirements = reqs();
  const useCases = ucs();
  let software = buildSoftwareArchitectureDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    previous: null,
  });
  software = {
    ...software,
    status: "approved",
    approvedAt: stamp,
  };
  let backend = buildBackendArchitectureDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    previous: null,
  });
  backend = { ...backend, status: "approved", approvedAt: stamp };
  let database = buildDatabaseArchitectureDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    backendArchitecture: backend,
    previous: null,
  });
  database = { ...database, status: "approved", approvedAt: stamp };
  let api = buildApiArchitectureDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    backendArchitecture: backend,
    databaseArchitecture: database,
    previous: null,
  });
  api = { ...api, status: "approved", approvedAt: stamp };
  let security = buildSecurityArchitectureDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    backendArchitecture: backend,
    databaseArchitecture: database,
    apiArchitecture: api,
    previous: null,
  });
  security = { ...security, status: "approved", approvedAt: stamp };
  const { performance, scalability } = buildPerformanceScalabilityDecisions({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    backendArchitecture: backend,
    databaseArchitecture: database,
    apiArchitecture: api,
    securityArchitecture: security,
    previousPerformance: null,
    previousScalability: null,
  });
  return {
    domainModel,
    requirements,
    useCases,
    software,
    backend,
    database,
    api,
    security,
    performance: {
      ...performance,
      status: "approved" as const,
      approvedAt: stamp,
    },
    scalability: {
      ...scalability,
      status: "approved" as const,
      approvedAt: stamp,
    },
  };
}

describe("cto engineering review board", () => {
  it("requires every specialist architect approved", () => {
    const chain = approvedChain();
    assert.throws(() =>
      buildCtoReviewDecision({
        sessionId: "sess-1",
        ...chain,
        softwareArchitecture: { ...chain.software, status: "draft" },
        backendArchitecture: chain.backend,
        databaseArchitecture: chain.database,
        apiArchitecture: chain.api,
        securityArchitecture: chain.security,
        performanceArchitecture: chain.performance,
        scalabilityArchitecture: chain.scalability,
        previous: null,
      }),
    );
  });

  it("produces cross-validation, conflict matrix, confidence, and readiness", () => {
    const chain = approvedChain();
    const review = buildCtoReviewDecision({
      sessionId: "sess-1",
      domainModel: chain.domainModel,
      requirements: chain.requirements,
      useCases: chain.useCases,
      softwareArchitecture: chain.software,
      backendArchitecture: chain.backend,
      databaseArchitecture: chain.database,
      apiArchitecture: chain.api,
      securityArchitecture: chain.security,
      performanceArchitecture: chain.performance,
      scalabilityArchitecture: chain.scalability,
      previous: null,
    });
    assert.equal(review.architect, "cto");
    assert.ok(review.crossValidation.length >= 7);
    assert.ok(review.dependencyReport.nodes.length >= 8);
    assert.ok(review.confidence.overall >= 0);
    assert.ok(review.confidence.consistency >= 0);
    assert.ok(review.readiness.readiness >= 0);
    assert.ok(review.readiness.productionReadiness >= 0);
    assert.ok(review.readiness.enterpriseReadiness >= 0);
    assert.ok(review.riskAnalysis.overall >= 0);
    assert.ok(review.recommendations.length > 0);
    assert.ok(
      review.dependencies.some((d) => d.startsWith("performance-architecture:")),
    );
    assert.match(
      review.governance,
      /approve|reject|needs_review|needs_rework|blocked/,
    );
  });

  it("flags microservices + sqlite style conflicts in cross validation", () => {
    const chain = approvedChain();
    const software = {
      ...chain.software,
      decision: ["Microservices" as const],
      status: "approved" as const,
    };
    const database = {
      ...chain.database,
      database: "SQLite" as const,
      status: "approved" as const,
    };
    const pairs = buildCrossValidation({
      software,
      backend: chain.backend,
      database,
      api: chain.api,
      security: chain.security,
      performance: chain.performance,
      scalability: chain.scalability,
    });
    assert.ok(
      pairs.some(
        (p) =>
          p.from === "backend" &&
          p.to === "database" &&
          p.status === "conflict",
      ),
    );
  });

  it("maps governance verdicts deterministically", () => {
    assert.equal(
      decideGovernance({
        conflictCount: 0,
        conflictErrors: 0,
        conflictWarnings: 0,
        missingApprovals: 1,
        consistency: 90,
        readiness: 90,
        riskOverall: 20,
      }),
      "blocked",
    );
    assert.equal(
      decideGovernance({
        conflictCount: 1,
        conflictErrors: 2,
        conflictWarnings: 0,
        missingApprovals: 0,
        consistency: 90,
        readiness: 90,
        riskOverall: 20,
      }),
      "reject",
    );
    assert.equal(
      decideGovernance({
        conflictCount: 0,
        conflictErrors: 0,
        conflictWarnings: 0,
        missingApprovals: 0,
        consistency: 90,
        readiness: 90,
        riskOverall: 20,
      }),
      "approve",
    );
  });

  it("is deterministic and never emits technology or implementation artifacts", () => {
    const chain = approvedChain();
    const input = {
      sessionId: "sess-1",
      domainModel: chain.domainModel,
      requirements: chain.requirements,
      useCases: chain.useCases,
      softwareArchitecture: chain.software,
      backendArchitecture: chain.backend,
      databaseArchitecture: chain.database,
      apiArchitecture: chain.api,
      securityArchitecture: chain.security,
      performanceArchitecture: chain.performance,
      scalabilityArchitecture: chain.scalability,
      previous: null,
    };
    const a = buildCtoReviewDecision(input);
    const b = buildCtoReviewDecision(input);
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
    assert.equal(raw.includes("terraform"), false);
    assert.equal(raw.includes("dockerfile"), false);
    assert.equal(raw.includes("npm install"), false);
    assert.ok(!("framework" in a));
    assert.ok(!("database" in a));
    assert.ok(!("endpoints" in a));
  });
});
