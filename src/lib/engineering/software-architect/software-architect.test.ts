import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeDomainSignals,
  buildSoftwareArchitectureDecision,
  scoreCandidates,
  validateSoftwareArchitecture,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";

function dm(
  partial: Partial<DomainModelPackagePayload> & {
    entities?: DomainModelPackagePayload["entities"];
    boundedContexts?: DomainModelPackagePayload["boundedContexts"];
  },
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
    entities: [],
    relationships: [],
    businessRules: [],
    events: [],
    commands: [],
    queries: [],
    boundedContexts: [],
    contextMap: [],
    modules: [],
    erDiagramMermaid: "erDiagram",
    validation: [],
    coverage: {
      requirementsWithEntities: [],
      requirementsWithoutEntities: [],
      useCasesWithEntities: [],
      useCasesWithoutEntities: [],
      coveragePercent: 90,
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

function reqs(nfrCount = 0): RequirementsPackagePayload {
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
        title: "Login",
        description: "auth",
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
    nonFunctional: Array.from({ length: nfrCount }, (_, i) => ({
      id: `NFR-${i + 1}`,
      category: "Scalability",
      title: "Scale horizontally",
      description: "Handle growth",
      metric: "rps",
      target: "1000",
      measurableTarget: "1000 rps",
      measurementMethod: "load test",
      priority: "P1" as const,
      risk: "medium" as const,
      riskFactors: [],
      validationMethod: "test",
      owner: "Domain",
      monitoringStrategy: "metrics",
      status: "proposed" as const,
      sources: [],
    })),
    businessConstraints: [],
    technicalConstraints: [],
    assumptions: [],
    dependencies: [],
    acceptance: [],
    risks: [],
    sourceInventory: [],
    traceability: {
      rows: [],
      uncoveredBlueprintSections: [],
      uncoveredIntelligenceFindings: [],
    },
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
        trigger: "Open app",
        preconditions: [],
        mainSuccessFlow: ["Enter credentials"],
        alternativeFlows: [],
        exceptions: [],
        postConditions: [],
        businessRules: ["Must authenticate"],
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
      summary: "fixture",
      addedUseCaseIds: [],
      removedUseCaseIds: [],
      changedUseCaseIds: [],
    },
    comments: [],
  };
}

function entity(id: string, kind: "entity" | "aggregate_root" = "entity") {
  return {
    id,
    name: id,
    description: id,
    purpose: id,
    owner: "Domain",
    kind,
    fields: [],
    validationRules: [],
    relationshipIds: [],
    businessRuleIds: [],
    lifecycle: [],
    relatedRequirements: ["FR-001"],
    relatedUseCases: ["UC-001"],
    boundedContextId: "CTX-001",
  };
}

describe("software architect engine", () => {
  it("prefers modular monolith for a small domain", () => {
    const decision = buildSoftwareArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm({
        entities: [entity("ENT-001", "aggregate_root"), entity("ENT-002")],
        boundedContexts: [
          {
            id: "CTX-001",
            name: "Core",
            description: "core",
            entityIds: ["ENT-001"],
            useCaseIds: ["UC-001"],
          },
        ],
        modules: [
          {
            id: "MOD-001",
            name: "Core Module",
            boundedContextId: "CTX-001",
            entityIds: ["ENT-001"],
          },
        ],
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
      }),
      requirements: reqs(0),
      useCases: ucs(),
      previous: null,
    });

    assert.ok(decision.decision.includes("Modular Monolith"));
    assert.ok(!decision.decision.includes("Microservices"));
    assert.equal(decision.architect, "software");
    assert.equal(decision.status, "draft");
    assert.ok(decision.relatedRequirements.includes("FR-001"));
    assert.ok(decision.relatedUseCases.includes("UC-001"));
  });

  it("scores microservices higher for large multi-context domains with scale NFRs", () => {
    const contexts = Array.from({ length: 7 }, (_, i) => ({
      id: `CTX-${i + 1}`,
      name: `Context${i + 1}`,
      description: "c",
      entityIds: [`ENT-${i + 1}`],
      useCaseIds: ["UC-001"],
    }));
    const entities = Array.from({ length: 20 }, (_, i) =>
      entity(`ENT-${i + 1}`, i % 3 === 0 ? "aggregate_root" : "entity"),
    );
    const events = Array.from({ length: 12 }, (_, i) => ({
      id: `EVT-${i + 1}`,
      name: `Event${i + 1}`,
      description: "e",
      relatedRequirements: ["FR-001"],
      relatedUseCases: ["UC-001"],
      relatedEntityIds: [`ENT-${(i % 20) + 1}`],
    }));

    const signals = analyzeDomainSignals({
      domainModel: dm({
        entities,
        boundedContexts: contexts,
        events,
        commands: events.map((e, i) => ({
          id: `CMD-${i + 1}`,
          name: `Cmd${i + 1}`,
          description: "c",
          relatedRequirements: ["FR-001"],
          relatedUseCases: ["UC-001"],
          relatedEntityIds: e.relatedEntityIds,
        })),
        queries: events.slice(0, 6).map((e, i) => ({
          id: `QRY-${i + 1}`,
          name: `Qry${i + 1}`,
          description: "q",
          readModel: `RM${i + 1}`,
          relatedRequirements: ["FR-001"],
          relatedUseCases: ["UC-001"],
          relatedEntityIds: e.relatedEntityIds,
        })),
        modules: contexts.map((c, i) => ({
          id: `MOD-${i + 1}`,
          name: `${c.name} Module`,
          boundedContextId: c.id,
          entityIds: c.entityIds,
        })),
      }),
      requirements: reqs(3),
      useCases: ucs(),
    });

    const ranked = scoreCandidates(signals);
    assert.ok(
      ranked.some(
        (r) =>
          r.patterns.includes("Microservices") &&
          r.score >= ranked.find((x) => x.patterns.includes("Modular Monolith"))!
            .score -
            5,
      ),
    );
  });

  it("flags over-engineering when microservices pair with a tiny domain", () => {
    const issues = validateSoftwareArchitecture({
      patterns: ["Microservices", "Event Driven"],
      signals: {
        entityCount: 4,
        aggregateCount: 1,
        boundedContextCount: 1,
        useCaseCount: 2,
        businessRuleCount: 1,
        eventCount: 1,
        commandCount: 1,
        queryCount: 1,
        relationshipCount: 2,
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
    });
    assert.ok(issues.some((i) => i.type === "over_engineering"));
  });

  it("detects incompatible Modular Monolith + Microservices", () => {
    const issues = validateSoftwareArchitecture({
      patterns: ["Modular Monolith", "Microservices"],
      signals: analyzeDomainSignals({
        domainModel: dm({}),
        requirements: reqs(),
        useCases: ucs(),
      }),
    });
    assert.ok(issues.some((i) => i.type === "architecture_conflict"));
  });

  it("is deterministic and never emits banned technology terms", () => {
    const input = {
      sessionId: "sess-1",
      domainModel: dm({
        entities: [entity("ENT-001", "aggregate_root")],
        boundedContexts: [
          {
            id: "CTX-001",
            name: "Auth",
            description: "a",
            entityIds: ["ENT-001"],
            useCaseIds: ["UC-001"],
          },
        ],
        modules: [
          {
            id: "MOD-001",
            name: "Auth Module",
            boundedContextId: "CTX-001",
            entityIds: ["ENT-001"],
          },
        ],
      }),
      requirements: reqs(1),
      useCases: ucs(),
      previous: null,
    };
    const a = buildSoftwareArchitectureDecision(input);
    const b = buildSoftwareArchitectureDecision(input);
    const strip = (d: typeof a) => ({
      ...d,
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
      id: "",
    });
    assert.deepEqual(strip(a), strip(b));

    const raw = JSON.stringify(a).toLowerCase();
    for (const banned of [
      "nestjs",
      "react",
      "postgresql",
      "docker",
      "kubernetes",
      "redis",
      "graphql",
      "jwt",
      "oauth",
      "prisma",
    ]) {
      assert.equal(raw.includes(banned), false, banned);
    }
  });

  it("includes required decision record fields", () => {
    const decision = buildSoftwareArchitectureDecision({
      sessionId: "sess-1",
      domainModel: dm({
        entities: [entity("ENT-001")],
        boundedContexts: [
          {
            id: "CTX-001",
            name: "Core",
            description: "c",
            entityIds: ["ENT-001"],
            useCaseIds: ["UC-001"],
          },
        ],
      }),
      requirements: reqs(),
      useCases: ucs(),
      previous: null,
    });
    assert.ok(decision.decision.length >= 1);
    assert.ok(decision.rationale.length > 0);
    assert.ok(decision.optionsConsidered.length >= 1);
    assert.ok(decision.pros.length >= 1);
    assert.ok(decision.cons.length >= 1);
    assert.ok(decision.confidence >= 0);
    assert.ok(decision.evidence.length >= 1);
    assert.ok(decision.groundedDomainObjects.length >= 1);
    assert.ok(decision.migrationPath.length >= 1);
    assert.ok(decision.futureEvolution.length >= 1);
    assert.ok(decision.scores.complexity >= 0);
  });
});
