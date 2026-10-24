import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { resetMemoryMarketplaceRepository, getMemoryMarketplaceRepository } from "./memory-repository";
import {
  adminReviewDataset,
  attemptPurchase,
  createDatasetDraft,
  downloadPurchasedDataset,
  fulfillMarketplacePurchase,
  importDatasetFile,
  resetMarketplaceCheckoutIdempotencyForTests,
  setSellerVerification,
  submitRightsAttestation,
  uploadEvidence,
  upsertMarketplaceProfile,
} from "./service";
import { resetMarketplaceRateLimitsForTests } from "./rate-limit";
import {
  handleMarketplaceStripeWebhook,
  signMarketplaceWebhookForTests,
  verifyMarketplaceStripeSignature,
} from "./webhook";

async function publishDataset(r: { repo: ReturnType<typeof getMemoryMarketplaceRepository> }) {
  await upsertMarketplaceProfile(
    "acc_seller",
    {
      role: "seller",
      displayName: "S",
      organization: "O",
      country: "US",
      businessContact: "s@example.com",
      businessType: "data",
    },
    r,
  );
  await setSellerVerification("admin", "acc_seller", "VERIFIED", "Approved for webhook suite", r);
  const dataset = await createDatasetDraft(
    "acc_seller",
    { title: "Pay", description: "x", proposedPriceCents: 1200 },
    r,
  );
  await importDatasetFile(
    "acc_seller",
    dataset.id,
    {
      filename: "ok.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\n"),
    },
    r,
  );
  await submitRightsAttestation(
    "acc_seller",
    dataset.id,
    {
      sourceName: "Internal",
      ownershipAuthority: "O",
      collectionMethod: "First party",
      licenceName: "Commercial",
      licenceUrl: null,
      dateCollected: "2026-01-01",
      updateFrequency: "Monthly",
      intendedResaleRights: "API",
      redistributionPermitted: true,
      commercialUsePermitted: true,
      attributionRequired: true,
      derivativeWorksPermitted: false,
      sublicensingPermitted: false,
      containsPersonalData: false,
      sellerAttestationAccepted: true,
      notes: "",
    },
    r,
  );
  await uploadEvidence(
    "acc_seller",
    dataset.id,
    {
      filename: "licence.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Licence grant text for webhook tests."),
      label: "licence",
    },
    r,
  );
  await adminReviewDataset("admin", dataset.id, "approve", "Legal rights approved webhook", r);
  await adminReviewDataset("admin", dataset.id, "publish", "Publish for webhook tests", r);
  return dataset;
}

describe("marketplace stripe webhook", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    resetMarketplaceCheckoutIdempotencyForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-webhook-${Date.now()}`;
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = "whsec_test_marketplace";
    delete process.env.FLY_APP_NAME;
  });

  it("rejects missing/invalid signatures and live events", async () => {
    const r = { repo: getMemoryMarketplaceRepository() };
    const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", livemode: false });
    const bad = await handleMarketplaceStripeWebhook(body, null, r);
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.code, "invalid_signature");

    const forged = await handleMarketplaceStripeWebhook(body, "t=1,v1=deadbeef", r);
    assert.equal(forged.ok, false);

    const liveBody = JSON.stringify({
      id: "evt_live",
      type: "checkout.session.completed",
      livemode: true,
      data: { object: { metadata: { marketplace_purchase_id: "x", noro_buyer_account_id: "y" } } },
    });
    const sig = signMarketplaceWebhookForTests(liveBody, "whsec_test_marketplace");
    const live = await handleMarketplaceStripeWebhook(liveBody, sig, r);
    assert.equal(live.ok, false);
    if (!live.ok) assert.equal(live.code, "live_events_rejected");
  });

  it("fails closed when webhook secret is missing or equals live secret", async () => {
    const r = { repo: getMemoryMarketplaceRepository() };
    delete process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_WEBHOOK_SECRET_TEST;
    delete process.env.STRIPE_TEST_WEBHOOK_SECRET;
    const body = JSON.stringify({ id: "evt_u", type: "checkout.session.completed", livemode: false });
    const unconfigured = await handleMarketplaceStripeWebhook(body, "t=1,v1=abc", r);
    assert.equal(unconfigured.ok, false);
    if (!unconfigured.ok) assert.equal(unconfigured.code, "webhook_unconfigured");

    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = "whsec_shared";
    process.env.STRIPE_LIVE_WEBHOOK_SECRET = "whsec_shared";
    const reused = await handleMarketplaceStripeWebhook(body, "t=1,v1=abc", r);
    assert.equal(reused.ok, false);
    if (!reused.ok) assert.equal(reused.code, "webhook_unconfigured");
    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = "whsec_test_marketplace";
    delete process.env.STRIPE_LIVE_WEBHOOK_SECRET;
  });

  it("rejects checkout completion webhooks while purchase mode is ledger", async () => {
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    const r = { repo: getMemoryMarketplaceRepository() };
    const body = JSON.stringify({
      id: "evt_ledger",
      type: "checkout.session.completed",
      livemode: false,
      data: {
        object: {
          metadata: { marketplace_purchase_id: "p1", noro_buyer_account_id: "b1" },
          payment_status: "paid",
          amount_total: 1000,
        },
      },
    });
    const sig = signMarketplaceWebhookForTests(body, "whsec_test_marketplace");
    const result = await handleMarketplaceStripeWebhook(body, sig, r);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "stripe_test_required");
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
  });

  it("verifies signature, fulfills pending purchase, and is idempotent", async () => {
    const secret = "whsec_test_marketplace";
    const ok = verifyMarketplaceStripeSignature("{}", signMarketplaceWebhookForTests("{}", secret), secret);
    assert.equal(ok.ok, true);

    const r = { repo: getMemoryMarketplaceRepository() };
    const dataset = await publishDataset(r);
    const pending = await attemptPurchase("acc_buyer", dataset.id, true, r);
    assert.equal(pending.status, "PENDING_PAYMENT");

    const payload = {
      id: "evt_ok_dup",
      type: "checkout.session.completed",
      livemode: false,
      data: {
        object: {
          id: "cs_test_1",
          amount_total: 1200,
          payment_status: "paid",
          metadata: {
            marketplace_purchase_id: pending.id,
            noro_buyer_account_id: "acc_buyer",
            marketplace_external_ref: pending.externalRef || "",
          },
        },
      },
    };
    const raw = JSON.stringify(payload);
    const sig = signMarketplaceWebhookForTests(raw, secret);
    const first = await handleMarketplaceStripeWebhook(raw, sig, r);
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.handled, true);
      assert.equal(first.outcome, "COMPLETED");
    }
    const second = await handleMarketplaceStripeWebhook(raw, sig, r);
    assert.equal(second.ok, true);

    const dl = await downloadPurchasedDataset("acc_buyer", dataset.id, "csv", r);
    assert.ok(dl.body.includes("company") || dl.body.length > 0);

    // Completed already — fulfill with wrong amount still returns completed (idempotent path)
    const again = await fulfillMarketplacePurchase({
      purchaseId: pending.id,
      buyerAccountId: "acc_buyer",
      eventId: "evt_after_complete",
      amountCents: 1,
      outcome: "completed",
      deps: r,
    });
    assert.equal(again.status, "COMPLETED");
  });

  it("handles cancel and refund outcomes", async () => {
    const r = { repo: getMemoryMarketplaceRepository() };
    const dataset = await publishDataset(r);
    const pending = await attemptPurchase("acc_buyer", dataset.id, true, r);
    const cancelBody = JSON.stringify({
      id: "evt_cancel",
      type: "checkout.session.expired",
      livemode: false,
      data: {
        object: {
          metadata: {
            marketplace_purchase_id: pending.id,
            noro_buyer_account_id: "acc_buyer",
          },
        },
      },
    });
    const sig = signMarketplaceWebhookForTests(cancelBody, "whsec_test_marketplace");
    const cancelled = await handleMarketplaceStripeWebhook(cancelBody, sig, r);
    assert.equal(cancelled.ok, true);
    if (cancelled.ok) assert.equal(cancelled.outcome, "CANCELLED");

    // New pending then complete then refund
    const pending2 = await attemptPurchase("acc_buyer2", dataset.id, true, r);
    const completeRaw = JSON.stringify({
      id: "evt_pay2",
      type: "checkout.session.completed",
      livemode: false,
      data: {
        object: {
          amount_total: 1200,
          payment_status: "paid",
          metadata: {
            marketplace_purchase_id: pending2.id,
            noro_buyer_account_id: "acc_buyer2",
          },
        },
      },
    });
    await handleMarketplaceStripeWebhook(
      completeRaw,
      signMarketplaceWebhookForTests(completeRaw, "whsec_test_marketplace"),
      r,
    );
    const refundRaw = JSON.stringify({
      id: "evt_refund2",
      type: "charge.refunded",
      livemode: false,
      data: {
        object: {
          metadata: {
            marketplace_purchase_id: pending2.id,
            noro_buyer_account_id: "acc_buyer2",
          },
        },
      },
    });
    const refunded = await handleMarketplaceStripeWebhook(
      refundRaw,
      signMarketplaceWebhookForTests(refundRaw, "whsec_test_marketplace"),
      r,
    );
    assert.equal(refunded.ok, true);
    if (refunded.ok) assert.equal(refunded.outcome, "REFUNDED");
  });
});
