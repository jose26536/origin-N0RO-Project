import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  TEST_INTERNAL_MARK_PAID,
  TEST_MODE_PAYMENT_NOTICE,
  VERIFIED_EXTERNAL_PAYMENT,
  classifyPaymentProvenance,
  isProviderVerifiedPayment,
  testMarkPaidResult,
} from "./provenance";

describe("payment provenance", () => {
  it("never treats a local paid/building row as provider-verified", () => {
    assert.equal(
      classifyPaymentProvenance({
        invoiceStatus: "paid",
        projectStatus: "building",
      }),
      TEST_INTERNAL_MARK_PAID,
    );
    assert.equal(
      isProviderVerifiedPayment({
        invoiceStatus: "paid",
        projectStatus: "building",
      }),
      false,
    );
    assert.equal(
      classifyPaymentProvenance({ invoiceStatus: "succeeded" }),
      TEST_INTERNAL_MARK_PAID,
    );
  });

  it("requires a provider event id for VERIFIED_EXTERNAL_PAYMENT", () => {
    assert.equal(
      classifyPaymentProvenance({
        invoiceStatus: "paid",
        providerEventId: "evt_stripe_test_123",
      }),
      VERIFIED_EXTERNAL_PAYMENT,
    );
    assert.equal(
      isProviderVerifiedPayment({ providerEventId: "evt_stripe_test_123" }),
      true,
    );
    assert.equal(
      isProviderVerifiedPayment({ providerEventId: "   " }),
      false,
    );
  });

  it("labels the fake mark-paid result as test/internal", () => {
    const result = testMarkPaidResult("building");
    assert.equal(result.ok, true);
    assert.equal(result.status, "building");
    assert.equal(result.provenance, TEST_INTERNAL_MARK_PAID);
    assert.equal(result.providerVerified, false);
  });
});

describe("fake checkout honesty (static)", () => {
  const markPaid = readFileSync("src/lib/product-preview/actions.ts", "utf8");
  const checkout = readFileSync("src/lib/actions/proposal.ts", "utf8");
  const commercialUi = readFileSync(
    "src/components/product-preview/CommercialProposalPhase.tsx",
    "utf8",
  );
  const dashboard = readFileSync(
    "src/components/product-preview/CustomerBuildDashboard.tsx",
    "utf8",
  );
  const publicView = readFileSync(
    "src/components/proposal/CustomerProposalView.tsx",
    "utf8",
  );
  const publicPage = readFileSync(
    "src/components/proposal/CustomerProposalPage.tsx",
    "utf8",
  );

  it("requires project ownership on the fake checkout path", () => {
    assert.match(
      checkout,
      /export async function completeCheckoutForProject[\s\S]*?requireOwnedProject\s*\(\s*projectId\s*\)/,
    );
    assert.match(
      markPaid,
      /export async function markProjectPaidAfterCheckout[\s\S]*?requireOwnedProject\s*\(\s*projectId\s*\)/,
    );
  });

  it("still writes invoice paid and project building (test/internal use)", () => {
    assert.match(markPaid, /status:\s*"paid"/);
    assert.match(markPaid, /status:\s*"building"/);
    assert.match(checkout, /return markProjectPaidAfterCheckout\(projectId\)/);
    assert.match(markPaid, /testMarkPaidResult/);
    const provenance = readFileSync("src/lib/payments/provenance.ts", "utf8");
    assert.match(provenance, /TEST_INTERNAL_MARK_PAID/);
  });

  it("does not call Stripe or any payment provider", () => {
    assert.doesNotMatch(markPaid, /stripe|Stripe|STRIPE_/);
    assert.doesNotMatch(checkout, /from ["']stripe["']|Stripe\(|STRIPE_SECRET/);
    const checkoutFn = checkout.slice(
      checkout.indexOf("export async function completeCheckoutForProject"),
    );
    assert.doesNotMatch(checkoutFn.slice(0, 500), /fetch\(/);
  });

  it("shows TEST MODE on customer checkout and post-pay surfaces", () => {
    for (const src of [commercialUi, dashboard, publicView, publicPage]) {
      assert.match(src, /TEST_MODE_PAYMENT_NOTICE|TestModePaymentNotice/);
    }
    assert.equal(
      TEST_MODE_PAYMENT_NOTICE,
      "TEST MODE — No real payment is processed.",
    );
    assert.match(commercialUi, /Confirm test payment/);
    assert.doesNotMatch(commercialUi, /Pay deposit → Unlock Execution OS/);
    assert.doesNotMatch(commercialUi, /Stripe Checkout connects in production/);
    assert.doesNotMatch(publicView, /ready for Stripe Checkout/);
    assert.doesNotMatch(publicPage, /ready for Stripe Checkout/);
    assert.match(dashboard, /Test payment confirmed/);
    const workspace = readFileSync("src/lib/commercial/workspace.ts", "utf8");
    assert.match(workspace, /no real charge/);
    assert.doesNotMatch(
      workspace,
      /Complete Stripe payment before Execution OS unlocks/,
    );
  });

  it("does not represent mark-paid as provider-verified", () => {
    const provenance = readFileSync("src/lib/payments/provenance.ts", "utf8");
    assert.match(provenance, /providerVerified:\s*false/);
    assert.match(markPaid, /return testMarkPaidResult\("building"\)/);
    assert.doesNotMatch(markPaid, /providerVerified:\s*true/);
    assert.equal(
      isProviderVerifiedPayment({
        invoiceStatus: "paid",
        projectStatus: "building",
      }),
      false,
    );
  });

  it("documents compilation unlock as currently implemented", () => {
    const previewIndex = readFileSync("src/lib/product-preview/index.ts", "utf8");
    const srcTree = readFileSync("src/lib/product-preview/actions.ts", "utf8");
    assert.match(previewIndex, /assertExecutionUnlocked/);
    assert.match(
      srcTree,
      /Payment is required before Execution OS and AI workers can start/,
    );
    const callers = [
      "src/lib/actions/proposal.ts",
      "src/components/product-preview/CommercialProposalPhase.tsx",
      "src/components/product-preview/CustomerBuildDashboard.tsx",
    ];
    for (const file of callers) {
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /assertExecutionUnlocked\s*\(/);
    }
  });
});
