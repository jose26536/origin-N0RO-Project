import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  applyMarketplaceMigration,
  createMarketplaceTestClient,
  marketplaceTestDatabaseUrl,
  resetMarketplaceTables,
} from "./test-database";
import { createPrismaMarketplaceRepository } from "./prisma-repository";
import { setMarketplaceRepositoryForTests } from "./repository";
import {
  adminReviewDataset,
  attemptPurchase,
  authorizeBuyerDatasetAccess,
  cancelImport,
  createDatasetDraft,
  importDatasetFile,
  submitRightsAttestation,
  upsertMarketplaceProfile,
} from "./service";

const hasDb = Boolean(marketplaceTestDatabaseUrl);

describe("marketplace prisma persistence (local test DB)", { skip: !hasDb }, () => {
  let db: PrismaClient;
  let storageRoot: string;

  before(async () => {
    db = createMarketplaceTestClient();
    await applyMarketplaceMigration(db);
  });

  after(async () => {
    setMarketplaceRepositoryForTests(null);
    await db.$disconnect();
  });

  beforeEach(async () => {
    await resetMarketplaceTables(db);
    storageRoot = mkdtempSync(path.join(tmpdir(), "noro-mkt-"));
    process.env.NORO_DATA_ROOT = storageRoot;
    process.env.NORO_MARKETPLACE_STORE = "prisma";
    setMarketplaceRepositoryForTests(createPrismaMarketplaceRepository(db));
  });

  after(async () => {
    try {
      if (storageRoot) rmSync(storageRoot, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  async function sellerProfile(accountId = "acc_seller") {
    const repo = createPrismaMarketplaceRepository(db);
    process.env.NORO_MARKETPLACE_PURCHASES_ENABLED = "1";
    process.env.NORO_MARKETPLACE_PURCHASE_MODE = "ledger";
    await upsertMarketplaceProfile(
      accountId,
      {
        role: "seller",
        displayName: "Seller",
        organization: "Org",
        country: "US",
        businessContact: "s@example.com",
        businessType: "data_provider",
      },
      { repo },
    );
    const { setSellerVerification } = await import("./service");
    await setSellerVerification(
      "admin_boot",
      accountId,
      "VERIFIED",
      "Approved for persistence suite",
      { repo },
    );
    return { repo };
  }

  const rightsBody = {
    sourceName: "Internal CRM",
    ownershipAuthority: "Org Inc",
    collectionMethod: "First-party",
    licenceName: "Custom resale",
    licenceUrl: null as string | null,
    dateCollected: "2026-09-01",
    updateFrequency: "Monthly",
    intendedResaleRights: "API",
    redistributionPermitted: true as boolean | null,
    commercialUsePermitted: true as boolean | null,
    attributionRequired: true as boolean | null,
    derivativeWorksPermitted: true as boolean | null,
    sublicensingPermitted: false as boolean | null,
    containsPersonalData: true as boolean | null,
    sellerAttestationAccepted: true,
    notes: "",
  };

  it("persists seller→scan→rights→admin→publish→catalog across client reinit", async () => {
    const { repo } = await sellerProfile();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Durable set", description: "Persist me", proposedPriceCents: 9900 },
      { repo },
    );

    const csv =
      "company,email,phone\nAcme LLC,ops@acme.example,+1 555 111 2222\nBeta Inc,hi@beta.example,+1 555 333 4444\n";
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "sample.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
      { repo },
    );
    assert.equal(imported.quality.status, "WARN");
    assert.equal(imported.dataset?.qualityWarnAccepted, false);

    await submitRightsAttestation("acc_seller", dataset.id, rightsBody, { repo });

    // Cross-tenant import denied
    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_other",
          dataset.id,
          { filename: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a\n1\n") },
          { repo },
        ),
      (e: Error & { code?: string }) => e.code === "forbidden",
    );

    // Unresolved/insufficient path already in REVIEW_REQUIRED; publish blocked before dual gates
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "too early to publish", { repo }),
      (e: Error & { code?: string }) => e.code === "publish_blocked",
    );

    await adminReviewDataset("admin1", dataset.id, "approve", "legal rights accepted by reviewer", {
      repo,
    });
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "WARN not accepted yet", { repo }),
      (e: Error & { code?: string }) => e.code === "publish_blocked",
    );

    await adminReviewDataset(
      "admin1",
      dataset.id,
      "accept_quality_warn",
      "Contact fields expected; risk accepted",
      { repo },
    );
    const published = await adminReviewDataset(
      "admin1",
      dataset.id,
      "publish",
      "publish after dual gates",
      { repo },
    );
    assert.equal(published.dataset?.status, "PUBLISHED");

    // Simulate process restart: new Prisma client + new repository instance
    setMarketplaceRepositoryForTests(null);
    const db2 = createMarketplaceTestClient();
    try {
      const repo2 = createPrismaMarketplaceRepository(db2);
      const restored = await repo2.getDataset(dataset.id);
      assert.ok(restored);
      assert.equal(restored!.status, "PUBLISHED");
      assert.equal(restored!.qualityWarnAccepted, true);
      assert.equal(restored!.legalStatus, "APPROVED");
      assert.ok(restored!.qualityWarnAcceptedReason);

      const quality = await repo2.getQualityReport(dataset.id);
      const rights = await repo2.getRightsReport(dataset.id);
      assert.ok(quality);
      assert.equal(quality!.status, "WARN");
      assert.ok(rights);
      assert.equal(rights!.status, "APPROVED");

      const audit = await repo2.listAudit(dataset.id);
      assert.ok(audit.some((a) => a.action === "admin_accept_quality_warn"));
      assert.ok(audit.some((a) => a.action === "admin_publish"));

      const catalog = await repo2.listPublishedDatasets();
      assert.equal(catalog.length, 1);
      assert.equal(catalog[0]!.id, dataset.id);

      await upsertMarketplaceProfile(
        "acc_buyer",
        {
          role: "buyer",
          displayName: "Buyer",
          organization: "BuyCo",
          country: "US",
          businessContact: "b@example.com",
          businessType: "agency",
        },
        { repo: repo2 },
      );
      const intent = await attemptPurchase("acc_buyer", dataset.id, true, { repo: repo2 });
      assert.equal(intent.status, "COMPLETED");
      const access = await authorizeBuyerDatasetAccess("acc_buyer", dataset.id, { repo: repo2 });
      assert.ok(access.purchase);
    } finally {
      await db2.$disconnect();
      setMarketplaceRepositoryForTests(createPrismaMarketplaceRepository(db));
    }
  });

  it("blocks FAIL quality and unresolved rights from publication", async () => {
    const { repo } = await sellerProfile("acc_fail");
    const dataset = await createDatasetDraft(
      "acc_fail",
      { title: "Fail set", description: "empty", proposedPriceCents: 100 },
      { repo },
    );
    const imported = await importDatasetFile(
      "acc_fail",
      dataset.id,
      { filename: "empty.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n") },
      { repo },
    );
    assert.equal(imported.quality.status, "FAIL");
    assert.equal(imported.dataset?.status, "BLOCKED");

    await assert.rejects(
      () =>
        adminReviewDataset("admin1", dataset.id, "accept_quality_warn", "cannot accept FAIL", {
          repo,
        }),
      (e: Error & { code?: string }) => e.code === "quality_warn_required",
    );

    const passDs = await createDatasetDraft(
      "acc_fail",
      { title: "Unresolved rights", description: "ok rows", proposedPriceCents: 100 },
      { repo },
    );
    await importDatasetFile(
      "acc_fail",
      passDs.id,
      {
        filename: "ok.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\n"),
      },
      { repo },
    );
    // No rights attestation → legal not APPROVED
    await assert.rejects(
      () => adminReviewDataset("admin1", passDs.id, "publish", "no legal approval", { repo }),
      (e: Error & { code?: string }) => e.code === "publish_blocked",
    );
  });

  it("rejects malformed uploads and supports import cancellation cleanup", async () => {
    const { repo } = await sellerProfile("acc_import");
    const dataset = await createDatasetDraft(
      "acc_import",
      { title: "Import edge", description: "x", proposedPriceCents: 100 },
      { repo },
    );

    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_import",
          dataset.id,
          { filename: "bad.pdf.csv", mimeType: "text/csv", buffer: Buffer.from("%PDF-1.4 fake") },
          { repo },
        ),
      (e: Error & { code?: string }) => e.code === "bad_signature",
    );

    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_import",
          dataset.id,
          {
            filename: "sheet.xlsx",
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]),
          },
          { repo },
        ),
      (e: Error & { code?: string }) => e.code === "unsupported_format",
    );

    // Create a RUNNING import row then cancel
    const imp = await repo.createImport({
      id: `mimp_cancel_${Date.now()}`,
      datasetId: dataset.id,
      ownerAccountId: "acc_import",
      status: "RUNNING",
      originalFilename: "pending.csv",
      mimeType: "text/csv",
      byteSize: 3,
      storageKey: "upload_pending.csv",
      estimatedRows: null,
      processedRows: 0,
      errorMessage: null,
      fieldMappingJson: "{}",
    });
    const cancelled = await cancelImport("acc_import", dataset.id, imp.id, { repo });
    assert.equal(cancelled?.status, "CANCELLED");
  });

  it("JSON import works and legal approve does not auto-accept WARN", async () => {
    const { repo } = await sellerProfile("acc_json");
    const dataset = await createDatasetDraft(
      "acc_json",
      { title: "JSON set", description: "json", proposedPriceCents: 100 },
      { repo },
    );
    const body = JSON.stringify([
      { email: "a@example.com", name: "A" },
      { email: "b@example.com", name: "B" },
    ]);
    const imported = await importDatasetFile(
      "acc_json",
      dataset.id,
      { filename: "rows.json", mimeType: "application/json", buffer: Buffer.from(body) },
      { repo },
    );
    assert.equal(imported.quality.status, "WARN");
    await submitRightsAttestation("acc_json", dataset.id, rightsBody, { repo });
    const afterLegal = await adminReviewDataset(
      "admin1",
      dataset.id,
      "approve",
      "legal only — not quality",
      { repo },
    );
    assert.equal(afterLegal.rights?.status, "APPROVED");
    assert.equal(afterLegal.dataset?.qualityWarnAccepted, false);
    assert.equal(afterLegal.dataset?.status, "REVIEW_REQUIRED");
  });
});

describe("marketplace persistence skip notice", { skip: hasDb }, () => {
  it("skips when NORO_MARKETPLACE_TEST_DATABASE_URL is unset", () => {
    assert.equal(marketplaceTestDatabaseUrl, undefined);
  });
});
