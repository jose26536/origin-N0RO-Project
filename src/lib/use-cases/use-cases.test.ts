import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveUseCases } from "./derive";
import { buildSystemFlows } from "./flows";
import { analyzeUseCaseCoverage } from "./coverage";
import { validateUseCasesPackage } from "./validation";
import { buildSequenceDiagrams } from "./sequences";
import type { FunctionalRequirement } from "@/lib/requirements";

const sources = [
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

describe("use case derivation", () => {
  it("creates one use case per functional requirement with related requirement link", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "User Login",
        description: "Authenticate with credentials",
        priority: "P0",
      }),
      fr({
        id: "FR-002",
        title: "Dashboard",
        description: "Show overview widgets",
        priority: "P1",
        dependencies: ["FR-001"],
      }),
    ];
    const useCases = deriveUseCases(functional);
    assert.equal(useCases.length, 2);
    assert.deepEqual(useCases[0].relatedRequirements, ["FR-001"]);
    assert.equal(useCases[0].id, "UC-001");
    assert.ok(useCases[0].mainSuccessFlow.length >= 3);
    assert.ok(useCases[0].businessRules.length >= 1);
    assert.ok(useCases[1].dependencies.includes("UC-001"));
  });

  it("only builds flows grounded in requirements", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "User Login",
        description: "Authenticate",
        priority: "P0",
      }),
    ];
    const useCases = deriveUseCases(functional);
    const flows = buildSystemFlows(functional, useCases);
    assert.ok(flows.some((f) => f.name === "Authentication"));
    assert.ok(!flows.some((f) => f.name === "Payment"));
  });

  it("reports uncovered requirements in coverage", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "Login",
        description: "auth",
        priority: "P0",
      }),
      fr({
        id: "FR-002",
        title: "Orphan",
        description: "unused",
        priority: "P2",
      }),
    ];
    const useCases = deriveUseCases([functional[0]]);
    const coverage = analyzeUseCaseCoverage(functional, useCases);
    assert.deepEqual(coverage.uncoveredRequirementIds, ["FR-002"]);
    assert.equal(coverage.coveragePercent, 50);
  });

  it("validates missing actors and duplicate names", () => {
    const a = deriveUseCases([
      fr({
        id: "FR-001",
        title: "Same",
        description: "one",
        priority: "P1",
        actors: ["unknown"],
      }),
    ])[0];
    const b = deriveUseCases([
      fr({
        id: "FR-002",
        title: "Same",
        description: "two",
        priority: "P1",
      }),
    ])[0];
    a.id = "UC-001";
    b.id = "UC-002";
    const issues = validateUseCasesPackage({
      useCases: [a, b],
      systemFlows: [],
    });
    assert.ok(issues.some((i) => i.type === "duplicate_use_case"));
    assert.ok(issues.some((i) => i.type === "missing_actor"));
  });

  it("emits valid mermaid sequence diagrams when matched", () => {
    const functional = [
      fr({
        id: "FR-001",
        title: "Checkout Payment",
        description: "Pay invoice",
        priority: "P0",
      }),
    ];
    const useCases = deriveUseCases(functional);
    const sequences = buildSequenceDiagrams(functional, useCases);
    assert.ok(sequences.some((s) => s.name === "Payments"));
    assert.match(sequences[0].mermaid, /^sequenceDiagram/m);
  });
});
