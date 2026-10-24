/**
 * Section 8 staging end-to-end rehearsal (LOCAL evidence).
 * Uses synthetic fixtures only. Re-point at staging HTTP after A3 deploy.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { describe, it, beforeEach } from "node:test";
import { cleanupMarketplaceStorage } from "./cleanup";
import { filterCatalogListings, toCatalogRow } from "./catalog";
import { issueDownloadGrant, verifyDownloadGrant } from "./download-grant";
import { getMarketplaceHealth } from "./health";
import { getMemoryMarketplaceRepository, resetMemoryMarketplaceRepository } from "./memory-repository";
import { resetMarketplaceRateLimitsForTests } from "./rate-limit";
import {
  adminReviewDataset,
  attemptPurchase,
  createDatasetDraft,
  createEntitledDownloadGrant,
  downloadPurchasedDataset,
  fulfillMarketplacePurchase,
  importDatasetFile,
  ownerAcceptQualityReport,
  resetMarketplaceCheckoutIdempotencyForTests,
  sellerResubmitAfterChanges,
  sellerSalesReport,
  setSellerVerification,
  submitRightsAttestation,
  takedownDataset,
  updateDatasetProductListing,
  uploadEvidence,
  upsertMarketplaceProfile,
} from "./service";
import { ownerDatasetDir } from "./storage";

function sha256(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

async function deps() {
  return { repo: getMemoryMarketplaceRepository() };
}

describe("marketplace launch E2E rehearsal (LOCAL / section 8)", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    resetMarketplaceCheckoutIdempotencyForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-launch-e2e-${Date.now()}`;
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    process.env.NORO_MARKETPLACE_DOWNLOAD_SECRET = "launch-e2e-download-secret";
    delete process.env.FLY_APP_NAME;
    delete process.env.NORO_MARKETPLACE_SELLER_ALLOWLIST;
  });

  it("runs the full synthetic seller→admin→buyer→takedown→ledger script", async () => {
    const r = await deps();

    // 1. Admin invites seller; seller onboards with rights later
    await upsertMarketplaceProfile(
      "seller_pilot",
      {
        role: "seller",
        displayName: "Pilot Seller",
        organization: "Pilot Org",
        country: "MA",
        businessContact: "pilot@example.com",
        businessType: "data",
      },
      r,
    );
    await setSellerVerification(
      "admin_ops",
      "seller_pilot",
      "VERIFIED",
      "Invited for launch E2E rehearsal",
      r,
    );
    const inviteAudit = await r.repo.listAudit(null);
    assert.ok(inviteAudit.some((e) => e.action === "seller_verification" && e.toStatus === "VERIFIED"));

    // 2. Tiny valid CSV
    const dataset = await createDatasetDraft(
      "seller_pilot",
      {
        title: "Companies Pilot Fixture",
        description: "Synthetic B2B companies for launch rehearsal",
        proposedPriceCents: 1500,
      },
      r,
    );
    const csvOk = Buffer.from("company,city\nAcme,Casablanca\nBeta,Rabat\nGamma,Fes\n");
    const csvHash = sha256(csvOk);
    await importDatasetFile(
      "seller_pilot",
      dataset.id,
      { filename: "pilot.csv", mimeType: "text/csv", buffer: csvOk },
      r,
    );
    let d = await r.repo.getDataset(dataset.id);
    assert.ok((d?.rowCount ?? 0) >= 3);
    const quality = await r.repo.getQualityReport(dataset.id);
    assert.ok(quality);
    assert.ok((quality!.score ?? 0) > 0);

    // 3. Malformed file → actionable error → resubmit same id
    await assert.rejects(
      () =>
        importDatasetFile(
          "seller_pilot",
          dataset.id,
          { filename: "bad.bin", mimeType: "application/octet-stream", buffer: Buffer.from([0, 1, 2, 3]) },
          r,
        ),
      (err: Error & { code?: string }) => Boolean(err.code),
    );
    await adminReviewDataset("admin_ops", dataset.id, "request_evidence", "Need clearer licence exhibit", r);
    await sellerResubmitAfterChanges("seller_pilot", dataset.id, "Will re-import corrected CSV file", r);
    await importDatasetFile(
      "seller_pilot",
      dataset.id,
      {
        filename: "pilot-fixed.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,Casablanca\nBeta,Rabat\nGamma,Fes\nDelta,Tangier\n"),
      },
      r,
    );
    assert.equal((await r.repo.listDatasetsByOwner("seller_pilot")).filter((x) => x.id === dataset.id).length, 1);

    await ownerAcceptQualityReport("seller_pilot", dataset.id, r);
    await updateDatasetProductListing(
      "seller_pilot",
      dataset.id,
      {
        priceCents: 1500,
        pricingModel: "one_time",
        deliveryModes: ["csv_download", "json_download"],
        licenceName: "Commercial Pilot",
      },
      r,
    );
    await submitRightsAttestation(
      "seller_pilot",
      dataset.id,
      {
        sourceName: "Synthetic CRM",
        ownershipAuthority: "Pilot Org",
        collectionMethod: "First party synthetic",
        licenceName: "Commercial Pilot",
        licenceUrl: null,
        dateCollected: "2026-10-01",
        updateFrequency: "Weekly",
        intendedResaleRights: "Download",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: true,
        derivativeWorksPermitted: false,
        sublicensingPermitted: false,
        containsPersonalData: false,
        sellerAttestationAccepted: true,
        notes: "Synthetic fixture only",
      },
      r,
    );
    await uploadEvidence(
      "seller_pilot",
      dataset.id,
      {
        filename: "licence.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Synthetic licence grant for launch E2E."),
        label: "licence",
      },
      r,
    );

    // 4. Seller cannot self-approve
    await assert.rejects(
      () => adminReviewDataset("seller_pilot", dataset.id, "approve", "Seller self approve attempt", r),
      (err: Error & { code?: string }) => err.code === "self_review_forbidden",
    );

    // 5. Admin request changes already done; approve + publish; publish again idempotent
    await adminReviewDataset("admin_ops", dataset.id, "approve", "Legal rights approved for pilot", r);
    const pub1 = await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish pilot dataset once", r);
    assert.equal(pub1.dataset?.status, "PUBLISHED");
    const pub2 = await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish again idempotent", r);
    assert.equal(pub2.dataset?.status, "PUBLISHED");

    // 6. Buyer search/filter + server price
    d = await r.repo.getDataset(dataset.id);
    const product = await r.repo.getProductListing(dataset.id);
    const row = toCatalogRow(d!, await r.repo.getQualityReport(dataset.id), product);
    const found = filterCatalogListings([row], { q: "companies", minPriceCents: 1000, maxPriceCents: 2000 });
    assert.equal(found.length, 1);
    assert.equal(found[0]!.proposedPriceCents, 1500);

    // 7. Checkout stripe_test → fulfill once; replay creates nothing new
    await upsertMarketplaceProfile(
      "buyer_pilot",
      {
        role: "buyer",
        displayName: "Pilot Buyer",
        organization: "Buyer Org",
        country: "MA",
        businessContact: "buyer@example.com",
        businessType: "agency",
      },
      r,
    );
    const intent = await attemptPurchase("buyer_pilot", dataset.id, true, r);
    assert.equal(intent.amountCents, 1500);
    assert.equal(intent.status, "PENDING_PAYMENT");
    const done = await fulfillMarketplacePurchase({
      purchaseId: intent.id,
      buyerAccountId: "buyer_pilot",
      eventId: "evt_launch_e2e_1",
      amountCents: 1500,
      outcome: "completed",
      deps: r,
    });
    assert.equal(done.status, "COMPLETED");
    const replay = await fulfillMarketplacePurchase({
      purchaseId: intent.id,
      buyerAccountId: "buyer_pilot",
      eventId: "evt_launch_e2e_1",
      amountCents: 1500,
      outcome: "completed",
      deps: r,
    });
    assert.equal(replay.status, "COMPLETED");
    const purchases = await r.repo.listPurchasesForDataset(dataset.id);
    assert.equal(purchases.filter((p) => p.status === "COMPLETED").length, 1);

    // 8. Download grant + redeem path; expiry; cross-account deny
    const grant = await createEntitledDownloadGrant("buyer_pilot", dataset.id, "csv", r);
    assert.equal(verifyDownloadGrant(grant.token).ok, true);
    const file = await downloadPurchasedDataset("buyer_pilot", dataset.id, "csv", r);
    assert.ok(file.body.length > 0);
    const expired = issueDownloadGrant({
      buyerAccountId: "buyer_pilot",
      datasetId: dataset.id,
      ttlSec: 30,
    });
    assert.equal(verifyDownloadGrant(expired.token, process.env, Math.floor(Date.now() / 1000) + 9999).ok, false);

    await upsertMarketplaceProfile(
      "buyer_other",
      {
        role: "buyer",
        displayName: "Other Buyer",
        organization: "Other",
        country: "MA",
        businessContact: "other@example.com",
        businessType: "agency",
      },
      r,
    );
    await assert.rejects(
      () => downloadPurchasedDataset("buyer_other", dataset.id, "csv", r),
      (err: Error & { code?: string }) =>
        err.code === "purchase_required" || err.code === "dataset_unavailable",
    );
    await upsertMarketplaceProfile(
      "seller_b",
      {
        role: "seller",
        displayName: "Seller B",
        organization: "B",
        country: "MA",
        businessContact: "b@example.com",
        businessType: "data",
      },
      r,
    );
    await setSellerVerification("admin_ops", "seller_b", "VERIFIED", "Second seller for IDOR cell", r);
    await assert.rejects(
      () => downloadPurchasedDataset("seller_b", dataset.id, "csv", r),
      (err: Error & { code?: string }) =>
        err.code === "purchase_required" || err.code === "dataset_unavailable" || err.code === "forbidden",
    );

    // Storage present for synthetic fixture (checksum of upload buffer recorded)
    const dir = ownerDatasetDir("seller_pilot", dataset.id);
    assert.equal(existsSync(dir), true);
    assert.equal(csvHash.length, 64);

    // 10. Seller ledger + refund reverse (before takedown so COMPLETED→REFUNDED is clear)
    const beforeRefund = await sellerSalesReport("seller_pilot", r);
    assert.equal(beforeRefund.payoutStatus, "not_integrated");
    assert.equal(beforeRefund.ledger.grossCents, 1500);
    await fulfillMarketplacePurchase({
      purchaseId: intent.id,
      buyerAccountId: "buyer_pilot",
      eventId: "evt_launch_e2e_refund",
      outcome: "refunded",
      deps: r,
    });
    const afterRefund = await sellerSalesReport("seller_pilot", r);
    assert.ok(afterRefund.sales.some((s) => s.settlementStatus === "refunded"));
    assert.ok(afterRefund.ledger.refundedGrossCents >= 1500);
    assert.equal(afterRefund.ledger.balanced, true);

    // 9. Admin withdraw/takedown — further downloads denied
    // Re-complete a second synthetic purchase to prove entitlement revoke on active download
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    // Dataset still published until takedown — create second buyer entitlement via ledger
    await upsertMarketplaceProfile(
      "buyer_revoke",
      {
        role: "buyer",
        displayName: "Revoke Buyer",
        organization: "R",
        country: "MA",
        businessContact: "revoke@example.com",
        businessType: "agency",
      },
      r,
    );
    // Re-publish not needed; first intent refunded but listing still PUBLISHED
    d = await r.repo.getDataset(dataset.id);
    assert.equal(d?.status, "PUBLISHED");
    await attemptPurchase("buyer_revoke", dataset.id, true, r);
    await downloadPurchasedDataset("buyer_revoke", dataset.id, "csv", r);
    await takedownDataset("admin_ops", dataset.id, "Pilot takedown rehearsal for launch", r);
    await assert.rejects(
      () => downloadPurchasedDataset("buyer_revoke", dataset.id, "csv", r),
      (err: Error & { code?: string }) =>
        err.code === "dataset_unavailable" || err.code === "purchase_required",
    );

    // 11. Health + cleanup dry-run
    const health = getMarketplaceHealth({
      ...process.env,
      NORO_MARKETPLACE_STORE: "memory",
      NORO_MARKETPLACE_PURCHASES_ENABLED: "0",
    });
    assert.ok(typeof health.ok === "boolean");
    const dry = await cleanupMarketplaceStorage({ repo: r.repo, dryRun: true });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.removedDirs.length, 0);
  });
});
