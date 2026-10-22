import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { filterCatalogListings, toCatalogRow } from "./catalog";
import { issueDownloadGrant, verifyDownloadGrant } from "./download-grant";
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
  reconcileSellerLedger,
  resetMarketplaceCheckoutIdempotencyForTests,
  sellerResubmitAfterChanges,
  sellerSalesReport,
  setSellerVerification,
  submitRightsAttestation,
  updateDatasetProductListing,
  uploadEvidence,
  upsertMarketplaceProfile,
} from "./service";

async function verified(accountId: string) {
  const r = { repo: getMemoryMarketplaceRepository() };
  await upsertMarketplaceProfile(
    accountId,
    {
      role: "seller",
      displayName: accountId,
      organization: "Org",
      country: "US",
      businessContact: `${accountId}@example.com`,
      businessType: "data",
    },
    r,
  );
  await setSellerVerification("admin_ops", accountId, "VERIFIED", "Invited and approved for acceptance suite", r);
  return r;
}

async function publishReady(accountId: string, r: { repo: ReturnType<typeof getMemoryMarketplaceRepository> }, title = "Companies FR") {
  const dataset = await createDatasetDraft(
    accountId,
    { title, description: "B2B companies directory", proposedPriceCents: 2500 },
    r,
  );
  await importDatasetFile(
    accountId,
    dataset.id,
    {
      filename: "ok.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\nGamma,SF\n"),
    },
    r,
  );
  await submitRightsAttestation(
    accountId,
    dataset.id,
    {
      sourceName: "Internal CRM",
      ownershipAuthority: "Org",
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
    accountId,
    dataset.id,
    {
      filename: "licence.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Licence grant for acceptance tests."),
      label: "licence",
    },
    r,
  );
  return dataset;
}

describe("marketplace acceptance gaps", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    resetMarketplaceCheckoutIdempotencyForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-accept-${Date.now()}`;
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    process.env.NORO_MARKETPLACE_DOWNLOAD_SECRET = "test-download-secret";
    delete process.env.FLY_APP_NAME;
  });

  it("records admin invite/verify with actor and timestamp in audit", async () => {
    const r = await verified("acc_seller");
    const events = await r.repo.listAudit(null);
    assert.ok(
      events.some(
        (e) =>
          e.action === "seller_verification" &&
          e.actorAccountId === "admin_ops" &&
          e.toStatus === "VERIFIED" &&
          Boolean(e.createdAt),
      ),
    );
  });

  it("blocks self-review and supports request-changes resubmit on same dataset id", async () => {
    const r = await verified("acc_seller");
    const dataset = await publishReady("acc_seller", r);
    await assert.rejects(
      () => adminReviewDataset("acc_seller", dataset.id, "approve", "cannot self approve rights", r),
      (err: Error & { code?: string }) => err.code === "self_review_forbidden",
    );

    await adminReviewDataset("admin_ops", dataset.id, "request_evidence", "Need clearer licence exhibit", r);
    const afterRequest = await r.repo.getDataset(dataset.id);
    assert.equal(afterRequest?.status, "REVIEW_REQUIRED");

    const resubmitted = await sellerResubmitAfterChanges(
      "acc_seller",
      dataset.id,
      "Updated licence exhibit and will re-import",
      r,
    );
    assert.equal(resubmitted.dataset?.id, dataset.id);
    assert.equal(resubmitted.dataset?.status, "UPLOADED");

    await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "ok2.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\nDelta,CHI\n"),
      },
      r,
    );
    assert.equal((await r.repo.listDatasetsByOwner("acc_seller")).filter((d) => d.id === dataset.id).length, 1);
  });

  it("filters catalog and keeps checkout price equal to listing price", async () => {
    const r = await verified("acc_seller");
    const dataset = await publishReady("acc_seller", r, "Companies directory");
    await updateDatasetProductListing(
      "acc_seller",
      dataset.id,
      { priceCents: 4200, pricingModel: "one_time", deliveryModes: ["csv_download", "api"], licenceName: "Commercial" },
      r,
    );
    await adminReviewDataset("admin_ops", dataset.id, "approve", "Legal rights approved accept", r);
    await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish accept candidate now", r);

    const d = await r.repo.getDataset(dataset.id);
    const q = await r.repo.getQualityReport(dataset.id);
    const product = await r.repo.getProductListing(dataset.id);
    assert.ok(d && product);
    const row = toCatalogRow(d!, q, product);
    assert.equal(row.proposedPriceCents, 4200);
    assert.equal(row.category, "companies");

    const filtered = filterCatalogListings([row], { q: "companies", minPriceCents: 4000, maxPriceCents: 5000, format: "csv" });
    assert.equal(filtered.length, 1);
    const none = filterCatalogListings([row], { minPriceCents: 9000 });
    assert.equal(none.length, 0);

    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    const purchase = await attemptPurchase("acc_buyer", dataset.id, true, r);
    assert.equal(purchase.amountCents, 4200);
    assert.equal(purchase.amountCents, product!.priceCents);
  });

  it("issues short-lived signed download grants and rejects expired/forged tokens", async () => {
    const r = await verified("acc_seller");
    const dataset = await publishReady("acc_seller", r);
    await adminReviewDataset("admin_ops", dataset.id, "approve", "Legal rights approved grant", r);
    await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish grant candidate", r);
    await attemptPurchase("acc_buyer", dataset.id, true, r);

    const grant = await createEntitledDownloadGrant("acc_buyer", dataset.id, "csv", r);
    const ok = verifyDownloadGrant(grant.token);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.payload.buyerAccountId, "acc_buyer");
      assert.equal(ok.payload.datasetId, dataset.id);
    }
    const forged = verifyDownloadGrant(grant.token.replace(/\.[^.]+$/, ".aaaaaaaa"));
    assert.equal(forged.ok, false);

    const expired = issueDownloadGrant({
      buyerAccountId: "acc_buyer",
      datasetId: dataset.id,
      ttlSec: 30,
    });
    // Force expiry by verifying with future clock
    const past = verifyDownloadGrant(expired.token, process.env, Math.floor(Date.now() / 1000) + 10_000);
    assert.equal(past.ok, false);
    if (!past.ok) assert.equal(past.code, "grant_expired");

    await downloadPurchasedDataset("acc_buyer", dataset.id, "csv", r);
  });

  it("reconciles seller ledger across completed and refunded purchases", async () => {
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "stripe_test";
    const r = await verified("acc_seller");
    const dataset = await publishReady("acc_seller", r);
    await adminReviewDataset("admin_ops", dataset.id, "approve", "Legal rights approved ledger", r);
    await adminReviewDataset("admin_ops", dataset.id, "publish", "Publish ledger candidate", r);

    const p1 = await attemptPurchase("acc_b1", dataset.id, true, r);
    await fulfillMarketplacePurchase({
      purchaseId: p1.id,
      buyerAccountId: "acc_b1",
      eventId: "evt_ledger_1",
      amountCents: 2500,
      outcome: "completed",
      deps: r,
    });
    const p2 = await attemptPurchase("acc_b2", dataset.id, true, r);
    await fulfillMarketplacePurchase({
      purchaseId: p2.id,
      buyerAccountId: "acc_b2",
      eventId: "evt_ledger_2",
      amountCents: 2500,
      outcome: "completed",
      deps: r,
    });
    await fulfillMarketplacePurchase({
      purchaseId: p2.id,
      buyerAccountId: "acc_b2",
      eventId: "evt_ledger_refund",
      outcome: "refunded",
      deps: r,
    });

    const report = await sellerSalesReport("acc_seller", r);
    assert.equal(report.payoutStatus, "not_integrated");
    assert.equal(report.ledger.grossCents, 2500);
    assert.equal(report.ledger.refundedGrossCents, 2500);
    assert.equal(report.ledger.balanced, true);
    assert.ok(report.sales.some((s) => s.settlementStatus === "settled"));
    assert.ok(report.sales.some((s) => s.settlementStatus === "refunded"));

    const manual = reconcileSellerLedger(report.sales);
    assert.deepEqual(manual, report.ledger);
  });
});
