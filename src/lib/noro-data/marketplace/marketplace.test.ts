import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { nextDatasetStatus, canPublish } from "./decision";
import { neutralizeSpreadsheetFormula, signatureLooksValid, validateUploadMeta } from "./file-validation";
import { parseCsvStream, parseJsonRecords } from "./csv-import";
import { runQualityScan } from "./quality-scanner";
import { adminLegalDecision, runRightsScan } from "./rights-scanner";
import { createMemoryMarketplaceRepository, resetMemoryMarketplaceRepository } from "./memory-repository";
import {
  adminReviewDataset,
  attemptPurchase,
  createDatasetDraft,
  importDatasetFile,
  publicListingView,
  submitRightsAttestation,
  upsertMarketplaceProfile,
} from "./service";
import { Readable } from "node:stream";

describe("marketplace decision engine", () => {
  it("never publishes without quality PASS/WARN and legal APPROVED", () => {
    assert.equal(canPublish("PASS", "APPROVED", "APPROVED"), true);
    assert.equal(canPublish("WARN", "APPROVED", "APPROVED"), true);
    assert.equal(canPublish("FAIL", "APPROVED", "APPROVED"), false);
    assert.equal(canPublish("PASS", "UNRESOLVED", "APPROVED"), false);
    assert.equal(
      nextDatasetStatus({
        current: "SCANNING",
        qualityStatus: "PASS",
        legalStatus: "UNRESOLVED",
        highRiskBlocked: false,
      }),
      "REVIEW_REQUIRED",
    );
    assert.equal(
      nextDatasetStatus({
        current: "SCANNING",
        qualityStatus: "PASS",
        legalStatus: "REJECTED",
        highRiskBlocked: true,
      }),
      "BLOCKED",
    );
    assert.equal(
      nextDatasetStatus({
        current: "APPROVED",
        qualityStatus: "PASS",
        legalStatus: "APPROVED",
        highRiskBlocked: false,
        adminAction: "publish",
      }),
      "PUBLISHED",
    );
  });
});

describe("marketplace file validation", () => {
  it("accepts csv and rejects path-like names / formula injection prefix", () => {
    const ok = validateUploadMeta({
      filename: "../../evil.csv",
      mimeType: "text/csv",
      byteSize: 10,
      maxBytes: 1000,
      allowed: ["csv"],
    });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.filename, "evil.csv");
    assert.equal(neutralizeSpreadsheetFormula("=cmd()"), "'=cmd()");
    assert.equal(signatureLooksValid("csv", Buffer.from("a,b\n1,2\n")), true);
    assert.equal(signatureLooksValid("csv", Buffer.from("%PDF-1.4")), false);
  });
});

describe("marketplace scanners", () => {
  it("scores quality deterministically and redacts samples", async () => {
    const parsed = await parseCsvStream(
      Readable.from("email,name\na@example.com,Alice\nb@x.com,Bob\n"),
    );
    const q = runQualityScan("d1", parsed);
    assert.ok(q.score >= 0 && q.score <= 100);
    assert.ok(q.columns[0]!.samplesRedacted[0]!.includes("***"));
    assert.ok(q.notes.some((n) => /syntactic only/i.test(n)));
  });

  it("keeps uncertain rights in UNRESOLVED / manual review", () => {
    const r = runRightsScan({
      datasetId: "d1",
      rights: {
        sourceName: "Unknown",
        ownershipAuthority: "Seller",
        collectionMethod: "web scraping",
        licenceName: "TBD",
        licenceUrl: null,
        dateCollected: "2026-01-01",
        updateFrequency: "unknown",
        intendedResaleRights: "sell list",
        redistributionPermitted: null,
        commercialUsePermitted: true,
        attributionRequired: true,
        derivativeWorksPermitted: null,
        sublicensingPermitted: null,
        containsPersonalData: true,
        sellerAttestationAccepted: true,
        notes: "",
      },
      evidenceCount: 0,
    });
    assert.notEqual(r.status, "APPROVED");
    assert.equal(r.requiresManualReview, true);
    assert.ok(r.highRiskFlags.length >= 1);
    const approved = adminLegalDecision(r, "approve", "counsel cleared");
    assert.equal(approved.status, "APPROVED");
  });
});

describe("marketplace vertical slice service", () => {
  beforeEach(() => {
    resetMemoryMarketplaceRepository();
    process.env.NORO_DATA_ROOT = `/tmp/noro-marketplace-test-${Date.now()}`;
    process.env.NODE_TEST_CONTEXT = "1";
  });

  it("enforces ownership, scans import, gates publish and purchase", async () => {
    const repo = createMemoryMarketplaceRepository();
    // replace singleton
    resetMemoryMarketplaceRepository();
    const deps = { repo: resetMemoryMarketplaceRepository() as never };
    // use module singleton after reset
    const r = { repo: (await import("./memory-repository")).getMemoryMarketplaceRepository() };

    await upsertMarketplaceProfile(
      "acc_seller",
      {
        role: "seller",
        displayName: "Seller One",
        organization: "Acme Data",
        country: "US",
        businessContact: "seller@example.com",
        businessType: "data_provider",
      },
      r,
    );

    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Sample contractors", description: "Test rows", proposedPriceCents: 5000 },
      r,
    );
    assert.equal(dataset.status, "UPLOADED");

    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_other",
          dataset.id,
          { filename: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a\n1\n") },
          r,
        ),
      /forbidden/,
    );

    const csv = "company,email,phone\nAcme LLC,ops@acme.example,+1 555 111 2222\nBeta Inc,hi@beta.example,+1 555 333 4444\n";
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "sample.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
      r,
    );
    assert.ok(imported.quality);
    assert.ok(["PASS", "WARN", "FAIL"].includes(imported.quality.status));
    assert.notEqual(imported.rights.status, "APPROVED");

    await submitRightsAttestation(
      "acc_seller",
      dataset.id,
      {
        sourceName: "Acme internal CRM extract",
        ownershipAuthority: "Acme Data Inc",
        collectionMethod: "First-party customer records",
        licenceName: "Bespoke resale licence",
        licenceUrl: null,
        dateCollected: "2026-09-01",
        updateFrequency: "Monthly",
        intendedResaleRights: "Paid API access",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: true,
        derivativeWorksPermitted: true,
        sublicensingPermitted: false,
        containsPersonalData: true,
        sellerAttestationAccepted: true,
        notes: "",
      },
      r,
    );

    // High quality alone cannot publish
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "too soon", r),
      /publish/,
    );

    await adminReviewDataset("admin1", dataset.id, "approve", "rights cleared by reviewer", r);
    const published = await adminReviewDataset("admin1", dataset.id, "publish", "list it", r);
    assert.equal(published.dataset?.status, "PUBLISHED");

    const listing = publicListingView(published.dataset!, imported.quality);
    assert.equal(listing.independentlyVerifiedFields, false);
    assert.ok(listing.attributionNotice);

    await upsertMarketplaceProfile(
      "acc_buyer",
      {
        role: "buyer",
        displayName: "Buyer",
        organization: "Buyer Co",
        country: "US",
        businessContact: "buyer@example.com",
        businessType: "agency",
      },
      r,
    );
    const intent = await attemptPurchase("acc_buyer", dataset.id, true, r);
    assert.equal(intent.status, "DISABLED");

    const jsonParsed = parseJsonRecords(Buffer.from(JSON.stringify([{ a: 1 }, { a: 2 }])));
    assert.equal(jsonParsed.rowCount, 2);

    void deps;
    void repo;
  });
});
