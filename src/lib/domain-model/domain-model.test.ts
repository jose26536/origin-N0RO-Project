import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveUseCases } from "@/lib/use-cases/derive";
import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import {
  analyzeDomainCoverage,
  buildDomainModelPackage,
  buildErDiagramMermaid,
  buildRelationships,
  discoverEntities,
  extractBusinessRules,
  validateDomainModel,
} from "./index";

const sources = [
  {
    layer: "blueprint" as const,
    section: "technical",
    ref: "blueprint.technical",
  },
];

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
    actors: ["Authenticated user"],
    triggers: [`User opens ${partial.title}`],
    preconditions: ["User is permitted"],
    postconditions: [`${partial.title} completed`],
    acceptanceCriteria: ["Success path works", "Failure path is clear"],
    estimatedStoryPoints: 5,
    estimatedDevelopmentTime: "3–5 days",
    testabilityScore: {
      value: 70,
      factors: [{ label: "criteria", contribution: 30, note: "ok" }],
    },
    status: "proposed",
    sources,
    ...partial,
  };
}

function packages(functional: FunctionalRequirement[]) {
  const useCases = deriveUseCases(functional);
  const requirements = {
    id: "req-pkg-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved" as const,
    blueprintVersion: 1,
    intelligenceVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    functional,
    nonFunctional: [],
    technical: [],
    security: [],
    compliance: [],
    integration: [],
    data: [],
    ux: [],
    performance: [],
    scalability: [],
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
    comments: [],
  } as unknown as RequirementsPackagePayload;

  const ucPkg = {
    id: "uc-pkg-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 1,
    status: "approved" as const,
    requirementsPackageId: requirements.id,
    requirementsPackageVersion: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    approvedAt: "2026-01-01T00:00:00.000Z",
    useCases,
    systemFlows: [],
    journey: { roles: [], nodes: [], edges: [] },
    stateMachines: [],
    permissions: [],
    sequences: [],
    coverage: {
      coveredRequirementIds: functional.map((f) => f.id),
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
  } satisfies UseCasesPackagePayload;

  return { requirements, useCases: ucPkg };
}

describe("domain model engine", () => {
  it("discovers entities with required fields and real upstream IDs", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "User Login",
        description: "Authenticate with credentials",
        priority: "P0",
      }),
      fr({
        id: "FR-002",
        title: "Create Project",
        description: "User creates a project workspace",
        priority: "P0",
      }),
    ];
    const useCases = deriveUseCases(functional);
    const entities = discoverEntities(functional, useCases);

    assert.ok(entities.some((e) => e.name === "User"));
    assert.ok(entities.some((e) => e.name === "Project"));
    for (const ent of entities) {
      assert.ok(ent.id);
      assert.ok(ent.name);
      assert.ok(ent.description);
      assert.ok(ent.purpose);
      assert.ok(ent.owner);
      assert.ok(Array.isArray(ent.fields));
      assert.ok(Array.isArray(ent.validationRules));
      assert.ok(Array.isArray(ent.relationshipIds));
      assert.ok(Array.isArray(ent.businessRuleIds));
      assert.ok(Array.isArray(ent.lifecycle));
      assert.ok(ent.relatedRequirements.every((id) => id.startsWith("FR-")));
      assert.ok(ent.relatedUseCases.every((id) => id.startsWith("UC-")));
    }
  });

  it("types relationships and produces valid Mermaid ER", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "User Login",
        description: "auth",
        priority: "P0",
      }),
      fr({
        id: "FR-002",
        title: "Create Project",
        description: "project workspace",
        priority: "P0",
      }),
    ];
    const useCases = deriveUseCases(functional);
    const entities = discoverEntities(functional, useCases);
    const relationships = buildRelationships(entities);
    assert.ok(relationships.length > 0);
    for (const rel of relationships) {
      assert.ok(
        [
          "one_to_one",
          "one_to_many",
          "many_to_many",
          "composition",
          "aggregation",
          "inheritance",
        ].includes(rel.type),
      );
    }
    const mermaid = buildErDiagramMermaid(entities, relationships);
    assert.match(mermaid, /^erDiagram/);
    assert.match(mermaid, /User/);
    assert.match(mermaid, /Project/);
  });

  it("only emits business rules with requirement or use case sources", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "Approve Proposal",
        description: "Proposal cannot be approved twice",
        priority: "P0",
        postconditions: ["Proposal approved"],
      }),
    ];
    const useCases = deriveUseCases(functional);
    const entities = discoverEntities(functional, useCases);
    const rules = extractBusinessRules(functional, useCases, entities);
    assert.ok(rules.length >= 1);
    for (const rule of rules) {
      assert.ok(
        rule.relatedRequirements.length > 0 || rule.relatedUseCases.length > 0,
      );
    }
  });

  it("grounds events, commands, and queries in use cases only", () => {
    const { requirements, useCases } = packages([
      fr({
        id: "FR-001",
        title: "User Register",
        description: "Register a new user account",
        priority: "P0",
        postconditions: ["User registered"],
      }),
      fr({
        id: "FR-002",
        title: "Get Dashboard",
        description: "View dashboard overview",
        priority: "P1",
      }),
    ]);
    const pkg = buildDomainModelPackage({
      id: "dm-1",
      projectId: "proj-1",
      version: 1,
      requirements,
      useCases,
      previous: null,
    });
    assert.ok(pkg.events.every((e) => e.relatedUseCases.length > 0));
    assert.ok(pkg.commands.every((c) => c.relatedUseCases.length > 0));
    assert.ok(pkg.queries.every((q) => q.relatedUseCases.length > 0));
    assert.equal(pkg.commands.length, useCases.useCases.length);
    assert.ok(pkg.queries.some((q) => /dashboard/i.test(q.name + q.readModel)));
    assert.ok(pkg.boundedContexts.length >= 1);
    assert.match(pkg.erDiagramMermaid, /^erDiagram/);
  });

  it("is deterministic for the same approved packages", () => {
    const { requirements, useCases } = packages([
      fr({
        id: "FR-001",
        title: "Pay Invoice",
        description: "Invoice payment checkout",
        priority: "P0",
        postconditions: ["Invoice paid"],
      }),
    ]);
    const a = buildDomainModelPackage({
      id: "dm-1",
      projectId: "proj-1",
      version: 1,
      requirements,
      useCases,
      previous: null,
    });
    const b = buildDomainModelPackage({
      id: "dm-1",
      projectId: "proj-1",
      version: 1,
      requirements,
      useCases,
      previous: null,
    });
    const stripVolatile = (pkg: typeof a) => ({
      ...pkg,
      createdAt: "",
      updatedAt: "",
      history: [],
      comments: [],
    });
    assert.deepEqual(stripVolatile(a), stripVolatile(b));
  });

  it("reports coverage gaps for requirements without entities", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "User Login",
        description: "auth",
        priority: "P0",
      }),
      fr({
        id: "FR-002",
        title: "Obscure Widget Sync",
        description: "sync widgets with no domain noun",
        priority: "P2",
      }),
    ];
    const useCases = deriveUseCases(functional);
    const entities = discoverEntities([functional[0]], useCases.slice(0, 1));
    const coverage = analyzeDomainCoverage({
      functional,
      useCases,
      entities,
    });
    assert.ok(coverage.requirementsWithoutEntities.includes("FR-002"));
  });

  it("surfaces validation issues without resolving them", () => {
    const entities = [
      {
        id: "ENT-001",
        name: "Dup",
        description: "a",
        purpose: "a",
        owner: "Domain",
        kind: "entity" as const,
        fields: [],
        validationRules: [],
        relationshipIds: [],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        boundedContextId: "ctx-1",
      },
      {
        id: "ENT-002",
        name: "Dup",
        description: "b",
        purpose: "b",
        owner: "Domain",
        kind: "entity" as const,
        fields: [],
        validationRules: [],
        relationshipIds: [],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: ["FR-001"],
        relatedUseCases: ["UC-001"],
        boundedContextId: "ctx-1",
      },
      {
        id: "ENT-003",
        name: "Orphan",
        description: "c",
        purpose: "c",
        owner: "Domain",
        kind: "entity" as const,
        fields: [],
        validationRules: [],
        relationshipIds: [],
        businessRuleIds: [],
        lifecycle: [],
        relatedRequirements: [],
        relatedUseCases: [],
        boundedContextId: "ctx-1",
      },
    ];
    const issues = validateDomainModel({
      entities,
      relationships: [
        {
          id: "REL-bad",
          type: "one_to_many",
          fromEntityId: "ENT-001",
          toEntityId: "MISSING",
          label: "bad",
          relatedRequirements: [],
          relatedUseCases: [],
        },
      ],
      businessRules: [],
      functional: [
        fr({
          id: "FR-001",
          title: "X",
          description: "x",
          priority: "P0",
        }),
      ],
      useCases: deriveUseCases([
        fr({
          id: "FR-001",
          title: "X",
          description: "x",
          priority: "P0",
        }),
      ]),
    });
    assert.ok(issues.some((i) => i.type === "duplicate_entity"));
    assert.ok(issues.some((i) => i.type === "invalid_relationship"));
    assert.ok(issues.some((i) => i.type === "unused_entity"));
  });

  it("never embeds SQL or Prisma in package output", () => {
    const { requirements, useCases } = packages([
      fr({
        id: "FR-001",
        title: "Create Project",
        description: "project",
        priority: "P0",
      }),
    ]);
    const pkg = buildDomainModelPackage({
      id: "dm-1",
      projectId: "proj-1",
      version: 1,
      requirements,
      useCases,
      previous: null,
    });
    const raw = JSON.stringify(pkg).toLowerCase();
    assert.equal(raw.includes("prisma"), false);
    assert.equal(raw.includes("create table"), false);
    assert.equal(raw.includes("select "), false);
  });
});
