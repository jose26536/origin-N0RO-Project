/**
 * Section 8 path with fake Stripe signed webhook events (LOCAL).
 * Uses in-memory repo + signMarketplaceWebhookForTests. Never hits network.
 */

import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { getMemoryMarketplaceRepository, resetMemoryMarketplaceRepository } from "./memory-repository";
import { resetMarketplaceRateLimitsForTests } from "./rate-limit";
import {
  adminReviewDataset,
  attemptPurchase,
  createDatasetDraft,
  createEntitledDownloadGrant,
  downloadPurchasedDataset,
  importDatasetFile,
  ownerAcceptQualityReport,
  resetMarketplaceCheckoutIdempotencyForTests,
  setSellerVerification,
  submitRightsAttestation,
  updateDatasetProductListing,
  uploadEvidence,
  upsertMarketplaceProfile,
} from "./service";
import {
  handleMarketplaceStripeWebhook,
  signMarketplaceWebhookForTests,
} from "./webhook";

const SECRET = "whsec_test_local_marketplace_only";

function checkoutEvent(opts: {
  id: string;
  purchaseId: string;
  buyerId: string;
  amountCents: number;
  livemode?: boolean;
  type?: string;
  paymentStatus?: string;
}) {
  return {
    id: opts.id,
    type: opts.type ?? "checkout.session.completed",
    livemode: opts.livemode ?? false,
    data: {
      object: {
        id: `cs_test_${opts.id}`,
        amount_total: opts.amountCents,
        payment_status: opts.paymentStatus ?? "paid",
        status: "complete",
        metadata: {
          marketplace_purchase_id: opts.purchaseId,
          noro_buyer_account_id: opts.buyerId,
        },
      },
    },
  };
}

describe("marketplace stripe-signed local E2E (LOCAL)", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    resetMarketplaceCheckoutIdempotencyForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-stripe-e2e-${Date.now()}`;
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET = SECRET;
    process.env.NORO_MARKETPLACE_DOWNLOAD_SECRET = "local-dl-secret";
    delete process.env.FLY_APP_NAME;
  });

  it("signs webhook, fulfills once, replays idempotently, grants download", async () => {
    const r = { repo: getMemoryMarketplaceRepository() };
    await upsertMarketplaceProfile(
      "seller_s",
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
    await setSellerVerification("admin_ops", "seller_s", "VERIFIED", "Invite for stripe signed e2e", r);
    const dataset = await createDatasetDraft(
      "seller_s",
      { title: "Companies Stripe Fixture", description: "Synthetic", proposedPriceCents: 2200 },
      r,
    );
    await importDatasetFile(
      "seller_s",
      dataset.id,
      {
        filename: "ok.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\n"),
      },
      r,
    );
    await ownerAcceptQualityReport("seller_s", dataset.id, r);
    await updateDatasetProductListing(
      "seller_s",
      dataset.id,
      {
        priceCents: 2200,
        pricingModel: "one_time",
        deliveryModes: ["csv_download"],
        licenceName: "Commercial",
      },
      r,
    );
    await submitRightsAttestation(
      "seller_s",
      dataset.id,
      {
        sourceName: "CRM",
        ownershipAuthority: "O",
        collectionMethod: "First party",
        licenceName: "Commercial",
        licenceUrl: null,
        dateCollected: "2026-01-01",
        updateFrequency: "Monthly",
        intendedResaleRights: "Download",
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
      "seller_s",
      dataset.id,
      {
        filename: "licence.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Synthetic licence."),
        label: "licence",
      },
      r,
    );
    await adminReviewDataset("admin_ops", dataset.id, "approve", "Legal rights approved stripe e2e", r);
    await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish stripe e2e listing", r);

    await upsertMarketplaceProfile(
      "buyer_s",
      {
        role: "buyer",
        displayName: "B",
        organization: "B",
        country: "US",
        businessContact: "b@example.com",
        businessType: "agency",
      },
      r,
    );
    const intent = await attemptPurchase("buyer_s", dataset.id, true, r);
    assert.equal(intent.status, "PENDING_PAYMENT");
    assert.equal(intent.amountCents, 2200);

    const body = JSON.stringify(
      checkoutEvent({
        id: "evt_signed_1",
        purchaseId: intent.id,
        buyerId: "buyer_s",
        amountCents: 2200,
      }),
    );
    const bad = await handleMarketplaceStripeWebhook(body, "t=1,v1=deadbeef", r);
    assert.equal(bad.ok, false);

    const sig = signMarketplaceWebhookForTests(body, SECRET);
    const ok = await handleMarketplaceStripeWebhook(body, sig, r);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.handled, true);

    const replay = await handleMarketplaceStripeWebhook(body, sig, r);
    assert.equal(replay.ok, true);
    if (replay.ok) assert.equal(replay.duplicate === true || replay.handled === true, true);

    const purchases = await r.repo.listPurchasesForDataset(dataset.id);
    assert.equal(purchases.filter((p) => p.status === "COMPLETED").length, 1);

    const grant = await createEntitledDownloadGrant("buyer_s", dataset.id, "csv", r);
    assert.ok(grant.token.includes("."));
    const file = await downloadPurchasedDataset("buyer_s", dataset.id, "csv", r);
    assert.ok(file.body.length > 0);

    // Live mode rejected
    const liveBody = JSON.stringify(
      checkoutEvent({
        id: "evt_live_reject",
        purchaseId: intent.id,
        buyerId: "buyer_s",
        amountCents: 2200,
        livemode: true,
      }),
    );
    const live = await handleMarketplaceStripeWebhook(
      liveBody,
      signMarketplaceWebhookForTests(liveBody, SECRET),
      r,
    );
    assert.equal(live.ok, false);
    if (!live.ok) assert.equal(live.code, "live_events_rejected");
  });
});
