import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { enrichFunctionalRequirement } from "./enrichment";
import { buildRequirementDependencyGraph } from "./dependency-graph";
import { detectRequirementConflicts } from "./conflicts";
import { computeCompletenessScore } from "./completeness";
import { analyzeCoverage } from "./coverage";
import { analyzeGaps } from "./gap-analysis";

const baseSources = [
  {
    layer: "blueprint" as const,
    section: "technical",
    ref: "blueprint.technical",
  },
  {
    layer: "intelligence" as const,
    section: "validation",
    ref: "intelligence.validation",
  },
];

describe("enrichment", () => {
  it("never leaves critical fields silently blank", () => {
    const enriched = enrichFunctionalRequirement(
      {
        id: "FR-001",
        title: "User Login",
        description: "Authenticate with email and password",
        priority: "P0",
        acceptanceCriteria: [
          "User can log in with valid credentials",
          "Invalid credentials show an error",
        ],
        status: "proposed",
        sources: baseSources,
      },
      [{ id: "FR-001", title: "User Login", priority: "P0" }],
    );

    assert.equal(typeof enriched.businessValue, "string");
    assert.ok(enriched.businessValue.length > 0);
    assert.ok(["low", "medium", "high", "unknown"].includes(enriched.complexity));
    assert.ok(enriched.complexityFactors.length > 0);
    assert.ok(enriched.riskFactors.length > 0);
    assert.ok(enriched.actors.length > 0);
    assert.ok(enriched.triggers.length > 0);
    assert.ok(enriched.preconditions.length > 0);
    assert.ok(enriched.postconditions.length > 0);
    assert.ok(enriched.testabilityScore.value >= 0);
    assert.ok(enriched.testabilityScore.factors.length > 0);
  });

  it("scores auth features with elevated complexity", () => {
    const enriched = enrichFunctionalRequirement(
      {
        id: "FR-002",
        title: "OAuth Login",
        description: "Authenticate via OAuth provider",
        priority: "P0",
        acceptanceCriteria: ["OAuth completes", "Session created"],
        status: "proposed",
        sources: baseSources,
      },
      [],
    );
    assert.ok(enriched.complexity === "medium" || enriched.complexity === "high");
  });
});

describe("dependency graph + conflicts", () => {
  it("detects circular dependencies", () => {
    const functional = [
      enrichFunctionalRequirement(
        {
          id: "FR-A",
          title: "A",
          description: "a",
          priority: "P1",
          acceptanceCriteria: ["a"],
          status: "proposed",
          sources: baseSources,
          dependencies: ["FR-B"],
        },
        [
          { id: "FR-A", title: "A", priority: "P1" },
          { id: "FR-B", title: "B", priority: "P1" },
        ],
      ),
      enrichFunctionalRequirement(
        {
          id: "FR-B",
          title: "B",
          description: "b",
          priority: "P1",
          acceptanceCriteria: ["b"],
          status: "proposed",
          sources: baseSources,
          dependencies: ["FR-A"],
        },
        [
          { id: "FR-A", title: "A", priority: "P1" },
          { id: "FR-B", title: "B", priority: "P1" },
        ],
      ),
    ];
    // Force circular deps (enrichment may overwrite inferred deps)
    functional[0].dependencies = ["FR-B"];
    functional[1].dependencies = ["FR-A"];

    const graph = buildRequirementDependencyGraph(functional);
    assert.ok(graph.cycles.length >= 1);

    const conflicts = detectRequirementConflicts(functional);
    assert.ok(conflicts.some((c) => c.type === "circular_dependency"));
  });

  it("detects duplicates and missing dependencies", () => {
    const a = enrichFunctionalRequirement(
      {
        id: "FR-001",
        title: "Dashboard",
        description: "main dashboard",
        priority: "P0",
        acceptanceCriteria: ["loads"],
        status: "proposed",
        sources: baseSources,
      },
      [],
    );
    const b = enrichFunctionalRequirement(
      {
        id: "FR-002",
        title: "Dashboard",
        description: "duplicate title",
        priority: "P2",
        acceptanceCriteria: ["loads"],
        status: "proposed",
        sources: baseSources,
      },
      [],
    );
    a.dependencies = ["FR-999"];
    const conflicts = detectRequirementConflicts([a, b]);
    assert.ok(conflicts.some((c) => c.type === "duplicate"));
    assert.ok(conflicts.some((c) => c.type === "missing_dependency"));
  });

  it("detects priority conflicts", () => {
    const auth = enrichFunctionalRequirement(
      {
        id: "FR-010",
        title: "Auth",
        description: "login",
        priority: "P3",
        acceptanceCriteria: ["ok"],
        status: "proposed",
        sources: baseSources,
      },
      [],
    );
    const dash = enrichFunctionalRequirement(
      {
        id: "FR-011",
        title: "Dashboard",
        description: "needs auth",
        priority: "P0",
        acceptanceCriteria: ["ok"],
        status: "proposed",
        sources: baseSources,
      },
      [],
    );
    dash.dependencies = ["FR-010"];
    const conflicts = detectRequirementConflicts([auth, dash]);
    assert.ok(conflicts.some((c) => c.type === "priority_conflict"));
  });
});

describe("coverage completeness gaps", () => {
  it("computes deterministic completeness factors", () => {
    const functional = [
      enrichFunctionalRequirement(
        {
          id: "FR-001",
          title: "Login",
          description: "Authenticate users",
          priority: "P0",
          acceptanceCriteria: ["valid login works", "invalid login fails"],
          status: "proposed",
          sources: baseSources,
        },
        [],
      ),
    ];
    const coverage = analyzeCoverage({
      functional,
      nonFunctional: [],
      businessConstraints: [],
      technicalConstraints: [],
      assumptions: [],
    });
    const completeness = computeCompletenessScore({
      functional,
      nonFunctional: [],
      coverage,
      conflicts: [],
      traceability: { rows: [], completeCount: 0, defectCount: 0, coveragePercent: 100 },
    });
    assert.equal(typeof completeness.score, "number");
    assert.ok(completeness.score >= 0 && completeness.score <= 100);
    assert.ok(completeness.factors.length >= 5);
    assert.equal(
      completeness.factors.reduce((s, f) => s + f.contribution, 0),
      completeness.score,
    );
  });

  it("gap analysis reports absence without inventing substitutes", () => {
    const gaps = analyzeGaps({
      functional: [],
      nonFunctional: [],
      sourceInventory: [],
    });
    assert.ok(gaps.items.length > 0);
    for (const item of gaps.items) {
      assert.match(item.observation, /No |missing|lacks|absent|Missing/i);
      assert.equal(item.relatedRequirementIds.length === 0 || Array.isArray(item.relatedRequirementIds), true);
    }
  });
});
