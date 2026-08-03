import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBuildPlan,
  buildDependencyMatrix,
  buildExecutionGraph,
  buildParallelGroups,
  computeCriticalPath,
  detectCircularPackages,
} from "./index";
import { buildCtoReviewDecision } from "@/lib/engineering/cto-review";
import { buildSoftwareArchitectureDecision } from "@/lib/engineering/software-architect";
import { buildBackendArchitectureDecision } from "@/lib/engineering/backend-architect";
import { buildDatabaseArchitectureDecision } from "@/lib/engineering/database-architect";
import { buildApiArchitectureDecision } from "@/lib/engineering/api-architect";
import { buildSecurityArchitectureDecision } from "@/lib/engineering/security-architect";
import { buildPerformanceScalabilityDecisions } from "@/lib/engineering/performance-architect";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { EngineeringSessionPayload } from "@/lib/engineering";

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
        description: "create project login auth",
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

function approvedEngineering() {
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
  software = { ...software, status: "approved", approvedAt: stamp };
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
  let cto = buildCtoReviewDecision({
    sessionId: "sess-1",
    domainModel,
    requirements,
    useCases,
    softwareArchitecture: software,
    backendArchitecture: backend,
    databaseArchitecture: database,
    apiArchitecture: api,
    securityArchitecture: security,
    performanceArchitecture: {
      ...performance,
      status: "approved",
      approvedAt: stamp,
    },
    scalabilityArchitecture: {
      ...scalability,
      status: "approved",
      approvedAt: stamp,
    },
    previous: null,
  });
  cto = { ...cto, status: "approved", approvedAt: stamp };

  const session = {
    id: "sess-1",
    projectId: "proj-1",
    version: 1,
    status: "approved",
    softwareArchitecture: software,
    backendArchitecture: backend,
    databaseArchitecture: database,
    apiArchitecture: api,
    securityArchitecture: security,
    performanceArchitecture: {
      ...performance,
      status: "approved",
      approvedAt: stamp,
    },
    scalabilityArchitecture: {
      ...scalability,
      status: "approved",
      approvedAt: stamp,
    },
    ctoReview: cto,
  } as EngineeringSessionPayload;

  return { domainModel, requirements, useCases, session, cto };
}

describe("engineering build planner", () => {
  it("builds a deterministic execution graph without cycles", () => {
    const { nodes, edges } = buildExecutionGraph();
    assert.ok(nodes.length >= 10);
    assert.ok(edges.length > 0);
    assert.equal(detectCircularPackages(nodes).length, 0);
    const path = computeCriticalPath(nodes);
    assert.ok(path.includes("Database"));
    assert.ok(path.includes("Deployment") || path.at(-1) === "Deployment" || path.length >= 4);
    assert.ok(buildParallelGroups(nodes).length >= 2);
    assert.equal(buildDependencyMatrix(nodes).length, nodes.length);
  });

  it("requires approved CTO review and engineering session", () => {
    const ctx = approvedEngineering();
    assert.throws(() =>
      buildBuildPlan({
        id: "bp-1",
        projectId: "proj-1",
        startupName: "Acme",
        version: 1,
        domainModel: ctx.domainModel,
        requirements: ctx.requirements,
        useCases: ctx.useCases,
        engineeringSession: { ...ctx.session, status: "draft" },
        ctoReview: ctx.cto,
        previous: null,
      }),
    );
    assert.throws(() =>
      buildBuildPlan({
        id: "bp-1",
        projectId: "proj-1",
        startupName: "Acme",
        version: 1,
        domainModel: ctx.domainModel,
        requirements: ctx.requirements,
        useCases: ctx.useCases,
        engineeringSession: ctx.session,
        ctoReview: { ...ctx.cto, status: "draft" },
        previous: null,
      }),
    );
  });

  it("produces phases, milestones, effort, resources, and readiness", () => {
    const ctx = approvedEngineering();
    const plan = buildBuildPlan({
      id: "bp-1",
      projectId: "proj-1",
      startupName: "Acme",
      version: 1,
      domainModel: ctx.domainModel,
      requirements: ctx.requirements,
      useCases: ctx.useCases,
      engineeringSession: ctx.session,
      ctoReview: ctx.cto,
      previous: null,
    });
    assert.equal(plan.phases.length, 6);
    assert.ok(plan.milestones.length >= 6);
    assert.equal(plan.effort.length, plan.phases.length);
    assert.equal(plan.resources.length, plan.phases.length);
    assert.ok(plan.criticalPath.length >= 3);
    assert.ok(plan.executionReadiness >= 0 && plan.executionReadiness <= 100);
    assert.ok(plan.bottlenecks.length > 0);
    assert.ok(
      plan.dependencies.some((d) => d.startsWith("cto-review:")),
    );
  });

  it("is deterministic and never emits code or technology choices as decisions", () => {
    const ctx = approvedEngineering();
    const input = {
      id: "bp-1",
      projectId: "proj-1",
      startupName: "Acme",
      version: 1,
      domainModel: ctx.domainModel,
      requirements: ctx.requirements,
      useCases: ctx.useCases,
      engineeringSession: ctx.session,
      ctoReview: ctx.cto,
      previous: null,
    };
    const a = buildBuildPlan(input);
    const b = buildBuildPlan(input);
    const strip = (p: typeof a) => ({
      ...p,
      id: "",
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
      audit: [],
    });
    assert.deepEqual(strip(a), strip(b));
    const raw = JSON.stringify(a).toLowerCase();
    assert.equal(raw.includes("npm install"), false);
    assert.equal(raw.includes("dockerfile"), false);
    assert.equal(raw.includes("generate prompt"), false);
    assert.ok(!("frameworkChoice" in a));
    assert.ok(!("generatedCode" in a));
  });
});
