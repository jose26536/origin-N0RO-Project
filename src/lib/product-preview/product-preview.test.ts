import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyImprovementHeuristics,
  computeDesignScore,
  generateProductPreview,
} from "./generate";
import { interpretComponentFeedback } from "./collaboration";
import type { BlueprintPayload } from "@/lib/brain/types";

function stubBlueprint(): BlueprintPayload {
  return {
    projectId: "p1",
    startupName: "Northwind Ops",
    status: "blueprint_ready",
    business: {
      businessSummary: "Ops for field teams",
      problem: "Teams lose track of jobs",
      solution: "Live job board with routing",
      targetCustomers: ["Field managers", "Dispatchers"],
      marketOpportunity: "SMB field services",
      businessModel: "SaaS subscription",
      risks: ["Adoption"],
      recommendations: ["Mobile first", "Offline sync"],
    },
    technical: null,
    product: {
      applicationPages: [
        {
          name: "Jobs",
          purpose: "Track field jobs",
          primaryActions: ["Create job", "Assign"],
        },
        {
          name: "Crew",
          purpose: "Manage crews",
          primaryActions: ["Invite", "Schedule"],
        },
      ],
      navigationStructure: [
        { label: "Jobs", children: ["List", "Map"] },
        { label: "Crew" },
      ],
      uxRecommendations: ["Clear status colors", "One-tap assign"],
    },
    architecture: null,
    database: null,
    api: null,
    roadmap: {
      phases: [
        { name: "Foundation", durationWeeks: 2, deliverables: ["Auth"] },
        { name: "Jobs", durationWeeks: 3, deliverables: ["Board"] },
      ],
      estimatedTimeline: "8 weeks",
      recommendedTeam: [{ role: "Engineer", count: 2, focus: "Full stack" }],
      milestones: ["MVP"],
    },
    pricing: {
      estimatedFixedPrice: 42000,
      currency: "USD",
      priceBreakdown: [{ item: "Build", amount: 42000 }],
      assumptions: [],
      exclusions: [],
    },
  };
}

describe("product preview generator", () => {
  it("builds interactive screens without lorem ipsum", () => {
    const preview = generateProductPreview({
      id: "prev1",
      projectId: "p1",
      version: 1,
      blueprint: stubBlueprint(),
      hints: { needsAdmin: true, customers: "Field managers" },
    });

    assert.ok(preview.screens.length >= 5);
    assert.ok(preview.screens.some((s) => s.kind === "landing"));
    assert.ok(preview.screens.some((s) => s.kind === "dashboard"));
    assert.ok(preview.navigation.length >= 4);
    for (const screen of preview.screens) {
      for (const section of screen.sections) {
        assert.equal(/lorem ipsum/i.test(section.title), false);
        assert.equal(/lorem ipsum/i.test(section.body ?? ""), false);
      }
    }
    assert.ok(preview.designScore.overall > 0);
    assert.ok(preview.app);
    assert.equal(preview.designScore.threshold, 95);
    assert.equal(preview.designScore.passes, true);
  });

  it("applies improve heuristics for blue + minimal", () => {
    const preview = generateProductPreview({
      id: "prev1",
      projectId: "p1",
      version: 1,
      blueprint: stubBlueprint(),
    });
    const polish = applyImprovementHeuristics(
      preview,
      "Use blue instead of purple. More minimal.",
    );
    assert.match(polish.brandOverrides.primary ?? "", /217|blue|hsl/i);
    assert.equal(polish.brandOverrides.radius, "sharp");
  });

  it("scores consistency from real structure", () => {
    const preview = generateProductPreview({
      id: "prev1",
      projectId: "p1",
      version: 1,
      blueprint: stubBlueprint(),
    });
    const score = computeDesignScore({
      brand: preview.brand,
      screens: preview.screens,
      theme: preview.theme,
      navigation: preview.navigation,
    });
    assert.equal(score.threshold, 95);
    assert.ok(typeof score.passes === "boolean");
  });

  it("initializes collaboration registry and interprets scoped patches", () => {
    const preview = generateProductPreview({
      id: "prev1",
      projectId: "p1",
      version: 1,
      blueprint: stubBlueprint(),
    });
    assert.ok(preview.collaboration);
    assert.ok(preview.collaboration!.registry.length >= 8);
    assert.ok(
      preview.collaboration!.registry.some((c) => c.id === "landing.hero"),
    );
    assert.ok(preview.collaboration!.suggestions.length > 0);

    const hero = preview.collaboration!.registry.find(
      (c) => c.id === "landing.cta",
    )!;
    const interpreted = interpretComponentFeedback({
      component: hero,
      comment: "Make this button larger and move it to the top",
    });
    assert.equal(interpreted.componentId, "landing.cta");
    assert.ok(interpreted.styleHints.includes("increase-size"));
    assert.ok(interpreted.styleHints.includes("move-to-top"));
    assert.match(interpreted.instruction, /Only regenerate affected/);
  });
});
