import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BlueprintPayload } from "@/lib/brain/types";
import {
  analyseCommercialContext,
  applyNegotiationAction,
  createCommercialWorkspace,
  negotiateCommercial,
  toggleScopeItem,
} from "./index";

function stubBlueprint(): BlueprintPayload {
  return {
    projectId: "p1",
    startupName: "Acme Field",
    status: "blueprint_ready",
    business: {
      businessSummary: "Field ops SaaS",
      problem: "Jobs slip",
      solution: "Live board",
      targetCustomers: ["Dispatchers", "Crew leads"],
      marketOpportunity: "SMB field",
      businessModel: "SaaS",
      risks: ["Adoption", "Integrations late"],
      recommendations: ["Mobile first"],
    },
    technical: {
      recommendedFeatures: [
        { name: "Jobs board", priority: "P0", description: "Kanban jobs" },
        { name: "Crew roster", priority: "P1", description: "Assign crew" },
        { name: "Reports", priority: "P2", description: "Weekly reports" },
      ],
      integrationNeeds: ["Twilio", "Stripe"],
      complexityAssessment: "Moderate complexity with payments",
      nonFunctionalRequirements: [],
      dataEntities: [],
    },
    product: {
      applicationPages: [
        { name: "Dashboard", purpose: "Overview", primaryActions: ["View"] },
        { name: "Jobs", purpose: "Manage jobs", primaryActions: ["Create"] },
        { name: "Admin", purpose: "Ops", primaryActions: ["Invite"] },
      ],
      navigationStructure: [{ label: "App" }],
      uxRecommendations: [],
    },
    architecture: {
      technicalStack: ["Next.js", "Postgres"],
      authentication: "Email magic link",
      payments: "Stripe Checkout",
      hosting: "Vercel",
      systemComponents: [],
      dataFlow: [],
    },
    database: null,
    api: null,
    roadmap: {
      phases: [
        { name: "Foundation", durationWeeks: 2, deliverables: ["Auth"] },
        { name: "Build", durationWeeks: 6, deliverables: ["Jobs"] },
      ],
      estimatedTimeline: "10 weeks",
      recommendedTeam: [{ role: "Engineer", count: 2, focus: "Full stack" }],
      milestones: ["MVP"],
    },
    pricing: {
      estimatedFixedPrice: 48000,
      currency: "EUR",
      priceBreakdown: [],
      assumptions: ["Single brand"],
      exclusions: [],
    },
  } as unknown as BlueprintPayload;
}

describe("commercial intelligence", () => {
  it("analyses blueprint and prices line items transparently", () => {
    const blueprint = stubBlueprint();
    const analysis = analyseCommercialContext({ blueprint });
    assert.ok(analysis.featureCount >= 3);
    assert.ok(analysis.engineeringWeeks >= 6);
    assert.match(analysis.riskBand, /low|medium|high/);

    const workspace = createCommercialWorkspace({ blueprint });
    assert.ok(workspace.lineItems.length >= 6);
    assert.ok(workspace.lineItems.some((i) => i.id === "auth"));
    assert.ok(workspace.lineItems.some((i) => i.id === "payments"));
    assert.ok(workspace.total > workspace.subtotal);
    assert.ok(workspace.timeline.length >= 6);
    assert.ok(workspace.paymentOptions.some((p) => p.recommended));
    assert.ok(workspace.roi.breakEvenMonths >= 3);
    for (const item of workspace.lineItems.filter((i) => i.included)) {
      assert.ok(item.explanation.length > 10);
      assert.ok(item.amount > 0);
    }
  });

  it("recalculates when scope is removed", () => {
    const workspace = createCommercialWorkspace({ blueprint: stubBlueprint() });
    const removable = workspace.lineItems.find(
      (i) => i.removable && i.included && i.category === "module",
    );
    assert.ok(removable);
    const next = toggleScopeItem(workspace, removable!.id, false);
    assert.equal(next.lineItems.find((i) => i.id === removable!.id)?.included, false);
    assert.ok(next.total < workspace.total);
    assert.ok(next.version > workspace.version);
  });

  it("negotiates expensive feedback without silent quality cuts", () => {
    const workspace = createCommercialWorkspace({ blueprint: stubBlueprint() });
    const negotiated = negotiateCommercial(workspace, "This is too expensive.");
    assert.ok(negotiated.negotiationLog[0]?.suggestions.length);
    assert.ok(
      negotiated.negotiationLog[0]!.suggestions.some((s) => s.action === "reduce_scope"),
    );
    const applied = applyNegotiationAction(negotiated, "monthly_payments");
    assert.equal(applied.selectedPaymentPlan, "monthly");
  });
});
