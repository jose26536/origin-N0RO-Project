import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BlueprintPayload } from "@/lib/brain/types";
import { generateProductPreview } from "@/lib/product-preview/generate";
import {
  improveProductApp,
  synthesizeProductApp,
} from "@/lib/product-synthesis/synthesize";
import { PRODUCT_SCORE_THRESHOLD } from "@/lib/product-synthesis/types";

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
          name: "Customers",
          purpose: "Manage customers",
          primaryActions: ["Create", "Search"],
        },
        {
          name: "Jobs",
          purpose: "Track field jobs",
          primaryActions: ["Create job", "Assign"],
        },
      ],
      navigationStructure: [{ label: "Jobs" }, { label: "Customers" }],
      uxRecommendations: ["Clear status colors"],
    },
    architecture: null,
    database: null,
    api: null,
    roadmap: {
      phases: [
        { name: "Foundation", durationWeeks: 2, deliverables: ["Auth"] },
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

describe("product synthesis", () => {
  it("synthesizes a live app with entity CRUD contract and score ≥95", () => {
    const preview = generateProductPreview({
      id: "prev1",
      projectId: "p1",
      version: 1,
      blueprint: stubBlueprint(),
      hints: { needsAdmin: true },
    });

    assert.ok(preview.app);
    assert.ok(preview.app!.entities.length >= 1);
    assert.ok(preview.app!.routes.some((r) => r.page === "dashboard"));
    assert.ok(preview.app!.files.some((f) => f.path.includes("Landing.tsx")));
    assert.ok(preview.app!.features.createEditDelete);
    assert.ok(preview.designScore.overall >= PRODUCT_SCORE_THRESHOLD);
    assert.equal(preview.designScore.passes, true);
  });

  it("improves incrementally without requiring full rebuild markers", () => {
    const blueprint = stubBlueprint();
    const brand = {
      name: "Northwind Ops",
      tagline: "Live jobs",
      industry: "SaaS",
      primary: "hsl(260 70% 60%)",
      accent: "hsl(200 80% 55%)",
      background: "#07080c",
      surface: "#0e1118",
      elevated: "#141824",
      text: "#fff",
      muted: "#9b98a8",
      border: "rgba(255,255,255,0.08)",
      fontDisplay: "sans-serif",
      fontBody: "sans-serif",
      mood: "premium minimal",
      radius: "soft" as const,
    };
    const app = synthesizeProductApp({
      blueprint,
      brand,
      theme: "dark",
    });
    const improved = improveProductApp({
      app,
      blueprint,
      brand,
      theme: "dark",
      instruction: "Use Stripe style and top navigation",
    });
    assert.equal(improved.app.layout, "top");
    assert.match(improved.brandPatches.primary ?? "", /217/);
    assert.ok(improved.app.affectedComponentIds.length > 0);
    assert.ok(improved.app.score.passes);
  });
});
