import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertTransition,
  buildDefaultRegistry,
  buildDependencyGraph,
  buildEngineeringSession,
  canTransition,
  createEmptyDecisions,
  detectCircularDependencies,
  detectConflicts,
  findDuplicateArchitectIds,
  topologicalOrder,
  validateEngineeringSession,
} from "./index";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { ArchitectDefinition } from "./types";

function fakeDomainModel(
  overrides?: Partial<DomainModelPackagePayload>,
): DomainModelPackagePayload {
  return {
    id: "dm-1",
    projectId: "proj-1",
    startupName: "Acme",
    version: 2,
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
      coveragePercent: 100,
    },
    history: [],
    diff: {
      fromVersion: null,
      toVersion: 2,
      summary: "fixture",
      addedEntityIds: [],
      removedEntityIds: [],
      changedEntityIds: [],
    },
    comments: [],
    ...overrides,
  };
}

describe("engineering brain core", () => {
  it("builds a default registry with twelve architects and no tech names", () => {
    const registry = buildDefaultRegistry();
    assert.equal(registry.length, 12);
    assert.ok(registry.some((a) => a.id === "cto"));
    assert.ok(registry.some((a) => a.id === "software"));
    const blob = JSON.stringify(registry).toLowerCase();
    for (const banned of [
      "nestjs",
      "postgresql",
      "kubernetes",
      "graphql",
      "redis",
      "docker",
      "jwt",
      "oauth",
    ]) {
      assert.equal(blob.includes(banned), false, banned);
    }
  });

  it("enforces workflow transitions", () => {
    assert.equal(canTransition("draft", "review"), true);
    assert.equal(canTransition("review", "approved"), true);
    assert.equal(canTransition("draft", "approved"), false);
    assert.throws(() => assertTransition("draft", "approved"));
  });

  it("builds dependency graph and topological order", () => {
    const registry = buildDefaultRegistry();
    const edges = buildDependencyGraph(registry);
    assert.ok(edges.length > 0);
    assert.ok(edges.some((e) => e.fromArchitect === "software"));
    const order = topologicalOrder(registry);
    assert.ok(order.indexOf("software") < order.indexOf("backend"));
    assert.ok(order.indexOf("backend") < order.indexOf("database"));
    assert.equal(order[order.length - 1], "cto");
  });

  it("detects circular dependencies without resolving them", () => {
    const registry: ArchitectDefinition[] = [
      {
        id: "software",
        label: "Software",
        role: "a",
        enabled: true,
        order: 1,
        dependencies: ["backend"],
        status: "enabled",
      },
      {
        id: "backend",
        label: "Backend",
        role: "b",
        enabled: true,
        order: 2,
        dependencies: ["software"],
        status: "enabled",
      },
    ];
    const cycles = detectCircularDependencies(registry);
    assert.ok(cycles.length >= 1);
  });

  it("creates empty decision slots with domain model sources only", () => {
    const registry = buildDefaultRegistry();
    const decisions = createEmptyDecisions({
      sessionId: "sess-1",
      registry,
      sources: [{ kind: "domain_model", ref: "dm-1@v2" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    assert.equal(decisions.length, 12);
    for (const d of decisions) {
      assert.equal(d.status, "draft");
      assert.ok(d.reason.includes("Awaiting"));
      assert.ok(d.sources.every((s) => s.kind === "domain_model"));
      assert.equal("decision" in d, false);
      assert.equal("framework" in d, false);
      assert.equal("technology" in d, false);
    }
  });

  it("detects duplicate decisions", () => {
    const registry = buildDefaultRegistry().slice(0, 1);
    const base = createEmptyDecisions({
      sessionId: "s",
      registry,
      sources: [{ kind: "domain_model", ref: "dm" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    const conflicts = detectConflicts({
      registry,
      decisions: [
        ...base,
        { ...base[0], id: "DEC-DUP", status: "draft" },
      ],
    });
    assert.ok(conflicts.some((c) => c.type === "duplicate_decision"));
  });

  it("builds deterministic sessions from the same domain model", () => {
    const dm = fakeDomainModel();
    const a = buildEngineeringSession({
      id: "sess-1",
      projectId: "proj-1",
      version: 1,
      domainModel: dm,
      previous: null,
    });
    const b = buildEngineeringSession({
      id: "sess-1",
      projectId: "proj-1",
      version: 1,
      domainModel: dm,
      previous: null,
    });
    const strip = (s: typeof a) => ({
      ...s,
      createdAt: "",
      updatedAt: "",
      history: [],
      audit: [],
      comments: [],
      arbitrations: s.arbitrations.map((x) => ({
        ...x,
        createdAt: "",
        id: "",
      })),
      conflicts: s.conflicts.map((c) => ({ ...c, id: "" })),
      decisions: s.decisions.map((d) => ({
        ...d,
        createdAt: "",
        updatedAt: "",
      })),
    });
    assert.deepEqual(strip(a), strip(b));
    assert.equal(a.domainModelVersion, 2);
    assert.equal(a.decisions.every((d) => d.reason.includes("Awaiting")), true);
  });

  it("validates duplicate architect registration", () => {
    const session = buildEngineeringSession({
      id: "sess-1",
      projectId: "proj-1",
      version: 1,
      domainModel: fakeDomainModel(),
      previous: null,
    });
    session.registry.push({ ...session.registry[0] });
    const issues = validateEngineeringSession(session, {
      domainModelApproved: true,
    });
    assert.ok(issues.some((i) => i.type === "duplicate_architect"));
    assert.deepEqual(findDuplicateArchitectIds(session.registry), [
      session.registry[0].id,
    ]);
  });

  it("never embeds banned technology strings in session payload shape", () => {
    const session = buildEngineeringSession({
      id: "sess-1",
      projectId: "proj-1",
      version: 1,
      domainModel: fakeDomainModel(),
      previous: null,
    });
    const raw = JSON.stringify(session).toLowerCase();
    for (const banned of [
      "nestjs",
      "postgresql",
      "kubernetes",
      "railway",
      "graphql",
      "prisma schema",
    ]) {
      assert.equal(raw.includes(banned), false, banned);
    }
  });
});
