import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { getMemoryMarketplaceRepository, resetMemoryMarketplaceRepository } from "./memory-repository";
import { resetMarketplaceRateLimitsForTests } from "./rate-limit";
import {
  adminReviewDataset,
  attemptPurchase,
  authorizeBuyerDatasetAccess,
  authorizePrivateDownload,
  createDatasetDraft,
  downloadPurchasedDataset,
  importDatasetFile,
  resetMarketplaceCheckoutIdempotencyForTests,
  sellerDeleteDataset,
  sellerWithdrawDataset,
  setSellerVerification,
  submitRightsAttestation,
  takedownDataset,
  updateDatasetProductListing,
  uploadEvidence,
  upsertMarketplaceProfile,
} from "./service";
import { sellerMayOperate } from "./policy";

describe("marketplace security matrix", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    resetMarketplaceCheckoutIdempotencyForTests();
    process.env.NORO_DATA_ROOT = `/tmp/noro-mp-sec-${Date.now()}`;
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    delete process.env.FLY_APP_NAME;
    delete process.env.NORO_MARKETPLACE_SELLER_ALLOWLIST;
  });

  async function verifiedSeller(accountId: string) {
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
    await setSellerVerification("admin", accountId, "VERIFIED", "Approved security matrix", r);
    return r;
  }

  async function publishFor(accountId: string, r: { repo: ReturnType<typeof getMemoryMarketplaceRepository> }) {
    const dataset = await createDatasetDraft(
      accountId,
      { title: `${accountId} set`, description: "sec", proposedPriceCents: 900 },
      r,
    );
    await importDatasetFile(
      accountId,
      dataset.id,
      {
        filename: "ok.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\n"),
      },
      r,
    );
    await submitRightsAttestation(
      accountId,
      dataset.id,
      {
        sourceName: "Internal",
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
        buffer: Buffer.from("Licence grant for security matrix."),
        label: "licence",
      },
      r,
    );
    await adminReviewDataset("admin", dataset.id, "approve", "Legal rights approved security", r);
    await adminReviewDataset("admin", dataset.id, "publish", "Publish security candidate", r);
    return dataset;
  }

  it("blocks buyers, unverified sellers, and cross-account mutations", async () => {
    const a = await verifiedSeller("acc_a");
    const b = await verifiedSeller("acc_b");
    const dsA = await publishFor("acc_a", a);

    await upsertMarketplaceProfile(
      "acc_buyer",
      {
        role: "buyer",
        displayName: "Buyer",
        organization: "Buy",
        country: "US",
        businessContact: "buy@example.com",
        businessType: "buyer",
      },
      a,
    );
    assert.equal(sellerMayOperate(await a.repo.getProfileByAccount("acc_buyer")).ok, false);

    await assert.rejects(
      () =>
        createDatasetDraft(
          "acc_buyer",
          { title: "Nope", description: "x", proposedPriceCents: 1 },
          a,
        ),
      (err: Error & { code?: string }) =>
        err.code === "seller_role_required" || err.code === "seller_not_approved",
    );

    await upsertMarketplaceProfile(
      "acc_unverified",
      {
        role: "seller",
        displayName: "U",
        organization: "U",
        country: "US",
        businessContact: "u@example.com",
        businessType: "data",
      },
      a,
    );
    await assert.rejects(
      () =>
        createDatasetDraft(
          "acc_unverified",
          { title: "Nope", description: "x", proposedPriceCents: 1 },
          a,
        ),
      (err: Error & { code?: string }) => err.code === "seller_not_approved",
    );

    for (const actor of ["acc_b", "acc_buyer"] as const) {
      await assert.rejects(
        () => authorizePrivateDownload(actor, dsA.id, "upload_x.csv", a),
        (err: Error & { code?: string }) => err.code === "forbidden",
      );
      await assert.rejects(
        () =>
          importDatasetFile(
            actor,
            dsA.id,
            { filename: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a\n1\n") },
            a,
          ),
        (err: Error & { code?: string }) => err.code === "forbidden",
      );
      await assert.rejects(
        () => sellerWithdrawDataset(actor, dsA.id, "Trying to withdraw foreign dataset", a),
        (err: Error & { code?: string }) => err.code === "forbidden",
      );
      await assert.rejects(
        () => sellerDeleteDataset(actor, dsA.id, "Trying to delete foreign dataset", a),
        (err: Error & { code?: string }) => err.code === "forbidden",
      );
      await assert.rejects(
        () =>
          updateDatasetProductListing(
            actor,
            dsA.id,
            { priceCents: 1, licenceName: "Stolen" },
            a,
          ),
        (err: Error & { code?: string }) => err.code === "forbidden",
      );
    }

    // Buyer can purchase own entitlement but not see A's private keys via owner download.
    const bought = await attemptPurchase("acc_buyer", dsA.id, true, a);
    assert.equal(bought.status, "COMPLETED");
    const access = await authorizeBuyerDatasetAccess("acc_buyer", dsA.id, a);
    assert.equal(access.asOwner, false);
    await downloadPurchasedDataset("acc_buyer", dsA.id, "csv", a);

    // B cannot download A's purchase entitlement.
    await assert.rejects(
      () => downloadPurchasedDataset("acc_b", dsA.id, "csv", b),
      (err: Error & { code?: string }) =>
        err.code === "purchase_required" || err.code === "not_for_sale",
    );

    // Path traversal blocked for owner too.
    await assert.rejects(
      () => authorizePrivateDownload("acc_a", dsA.id, "../escape.csv", a),
      (err: Error & { code?: string }) => err.code === "invalid_path",
    );
  });

  it("revokes buyer access after takedown and hides listing", async () => {
    const a = await verifiedSeller("acc_a");
    const ds = await publishFor("acc_a", a);
    await attemptPurchase("acc_buyer", ds.id, true, a);
    await downloadPurchasedDataset("acc_buyer", ds.id, "csv", a);

    await takedownDataset("admin", ds.id, "Confirmed rights dispute for takedown", a);
    const after = await a.repo.getDataset(ds.id);
    assert.equal(after?.status, "SUSPENDED");
    assert.equal((await a.repo.listPublishedDatasets()).some((d) => d.id === ds.id), false);

    await assert.rejects(
      () => downloadPurchasedDataset("acc_buyer", ds.id, "csv", a),
      (err: Error & { code?: string }) => err.code === "dataset_unavailable",
    );
    const purchases = await a.repo.listPurchasesForDataset(ds.id);
    assert.ok(purchases.every((p) => p.status !== "COMPLETED"));
  });

  it("rejects seller self-publish and suspended seller uploads after reject", async () => {
    const a = await verifiedSeller("acc_a");
    const ds = await createDatasetDraft(
      "acc_a",
      { title: "Self", description: "x", proposedPriceCents: 100 },
      a,
    );
    await assert.rejects(
      () => adminReviewDataset("acc_a", ds.id, "publish", "seller trying to self publish", a),
      (err: Error & { code?: string }) => err.code === "self_review_forbidden",
    );
    await assert.rejects(
      () => adminReviewDataset("acc_a", ds.id, "approve", "seller trying to self approve", a),
      (err: Error & { code?: string }) => err.code === "self_review_forbidden",
    );

    await setSellerVerification("admin", "acc_a", "REJECTED", "Seller suspended from marketplace", a);
    const profile = await a.repo.getProfileByAccount("acc_a");
    assert.equal(sellerMayOperate(profile).ok, false);
    await assert.rejects(
      () =>
        createDatasetDraft(
          "acc_a",
          { title: "Blocked", description: "x", proposedPriceCents: 100 },
          a,
        ),
      (err: Error & { code?: string }) => err.code === "seller_not_approved",
    );
  });
});
