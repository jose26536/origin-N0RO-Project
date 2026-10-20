import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { Readable } from "node:stream";
import {
  canPublish,
  explainDatasetState,
  nextDatasetStatus,
  qualityGateSatisfied,
  requireAdminReason,
} from "./decision";
import { neutralizeSpreadsheetFormula, signatureLooksValid, validateUploadMeta } from "./file-validation";
import { parseCsvStream, parseJsonRecords } from "./csv-import";
import { runQualityScan } from "./quality-scanner";
import { adminLegalDecision, runRightsScan } from "./rights-scanner";
import { resetMemoryMarketplaceRepository, getMemoryMarketplaceRepository } from "./memory-repository";
import {
  assertFileWithinLimit,
  publicImportView,
} from "./public-views";
import { MARKETPLACE_MAX_UPLOAD_BYTES } from "./storage";
import {
  adminReviewDataset,
  attemptPurchase,
  authorizeBuyerDatasetAccess,
  authorizePrivateDownload,
  createDatasetDraft,
  fileDatasetComplaint,
  importDatasetFile,
  openPrivateUploadStreamForOwner,
  publicListingView,
  submitRightsAttestation,
  takedownDataset,
  upsertMarketplaceProfile,
} from "./service";
import type { MarketplaceRepository } from "./types";

describe("marketplace decision engine", () => {
  it("keeps quality WARN blocked until explicit audited acceptance", () => {
    assert.equal(qualityGateSatisfied("PASS", false), true);
    assert.equal(qualityGateSatisfied("WARN", false), false);
    assert.equal(qualityGateSatisfied("WARN", true), true);
    assert.equal(qualityGateSatisfied("FAIL", true), false);

    assert.equal(
      canPublish({
        qualityStatus: "PASS",
        legalStatus: "APPROVED",
        status: "APPROVED",
        qualityWarnAccepted: false,
      }),
      true,
    );
    assert.equal(
      canPublish({
        qualityStatus: "WARN",
        legalStatus: "APPROVED",
        status: "APPROVED",
        qualityWarnAccepted: false,
      }),
      false,
    );
    assert.equal(
      canPublish({
        qualityStatus: "WARN",
        legalStatus: "APPROVED",
        status: "APPROVED",
        qualityWarnAccepted: true,
      }),
      true,
    );
    assert.equal(
      canPublish({
        qualityStatus: "FAIL",
        legalStatus: "APPROVED",
        status: "APPROVED",
        qualityWarnAccepted: true,
      }),
      false,
    );
    assert.equal(
      canPublish({
        qualityStatus: "PASS",
        legalStatus: "UNRESOLVED",
        status: "APPROVED",
        qualityWarnAccepted: false,
      }),
      false,
    );

    // Legal approve alone with WARN and no override → still REVIEW_REQUIRED
    assert.equal(
      nextDatasetStatus({
        current: "REVIEW_REQUIRED",
        qualityStatus: "WARN",
        legalStatus: "APPROVED",
        highRiskBlocked: false,
        qualityWarnAccepted: false,
        adminAction: "approve",
      }),
      "REVIEW_REQUIRED",
    );

    // Explicit WARN accept + legal APPROVED → APPROVED
    assert.equal(
      nextDatasetStatus({
        current: "REVIEW_REQUIRED",
        qualityStatus: "WARN",
        legalStatus: "APPROVED",
        highRiskBlocked: false,
        qualityWarnAccepted: true,
        adminAction: "accept_quality_warn",
      }),
      "APPROVED",
    );

    assert.equal(
      nextDatasetStatus({
        current: "SCANNING",
        qualityStatus: "PASS",
        legalStatus: "UNRESOLVED",
        highRiskBlocked: false,
        qualityWarnAccepted: false,
      }),
      "REVIEW_REQUIRED",
    );

    assert.equal(
      nextDatasetStatus({
        current: "SCANNING",
        qualityStatus: "FAIL",
        legalStatus: "UNRESOLVED",
        highRiskBlocked: false,
        qualityWarnAccepted: false,
      }),
      "BLOCKED",
    );

    assert.throws(
      () => requireAdminReason("short"),
      (err: Error & { code?: string }) => err.code === "reason_required",
    );
    assert.equal(requireAdminReason("Reviewed and cleared"), "Reviewed and cleared");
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
    assert.equal(q.status, "WARN"); // contact-shaped fields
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
    process.env.NORO_DATA_ROOT = `/tmp/noro-marketplace-test-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  });

  async function seedSeller() {
    const r = { repo: getMemoryMarketplaceRepository() };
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
    return r;
  }

  it("enforces ownership, scans import, requires audited WARN + legal before publish", async () => {
    const r = await seedSeller();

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

    const csv =
      "company,email,phone\nAcme LLC,ops@acme.example,+1 555 111 2222\nBeta Inc,hi@beta.example,+1 555 333 4444\n";
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "sample.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
      r,
    );
    assert.ok(imported.quality);
    assert.equal(imported.quality.status, "WARN");
    assert.equal(imported.dataset?.qualityWarnAccepted, false);
    assert.notEqual(imported.rights.status, "APPROVED");
    assert.ok(imported.dataset?.statusReason);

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

    // Publish without approvals → blocked
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "attempt early publish", r),
      (err: Error & { code?: string }) => err.code === "publish_blocked" || /publish/i.test(err.message),
    );

    // Legal approve alone must NOT publish and must NOT auto-accept WARN
    const afterLegal = await adminReviewDataset(
      "admin1",
      dataset.id,
      "approve",
      "rights cleared by reviewer",
      r,
    );
    assert.equal(afterLegal.rights?.status, "APPROVED");
    assert.equal(afterLegal.dataset?.qualityWarnAccepted, false);
    assert.notEqual(afterLegal.dataset?.status, "PUBLISHED");
    assert.equal(afterLegal.dataset?.status, "REVIEW_REQUIRED");

    // Publish still blocked without WARN acceptance
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "still too soon to publish", r),
      (err: Error & { code?: string }) => err.code === "publish_blocked",
    );

    // Empty reason rejected
    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "accept_quality_warn", "no", r),
      (err: Error & { code?: string }) => err.code === "reason_required",
    );

    const afterWarn = await adminReviewDataset(
      "admin1",
      dataset.id,
      "accept_quality_warn",
      "Contact fields expected for B2B list; risk accepted",
      r,
    );
    assert.equal(afterWarn.dataset?.qualityWarnAccepted, true);
    assert.equal(afterWarn.dataset?.status, "APPROVED");
    assert.ok(afterWarn.dataset?.qualityWarnAcceptedBy === "admin1");

    const published = await adminReviewDataset("admin1", dataset.id, "publish", "list after dual gates", r);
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

    await assert.rejects(
      () => authorizeBuyerDatasetAccess("acc_buyer", dataset.id, r),
      (err: Error & { code?: string }) => err.code === "purchase_required",
    );

    const jsonParsed = parseJsonRecords(Buffer.from(JSON.stringify([{ a: 1 }, { a: 2 }])));
    assert.equal(jsonParsed.rowCount, 2);

    const audit = await r.repo.listAudit(dataset.id);
    assert.ok(audit.some((a) => a.action === "admin_accept_quality_warn"));
    assert.ok(audit.some((a) => a.action === "admin_approve"));
    assert.ok(audit.some((a) => a.action === "admin_publish"));
  });

  it("blocks FAIL quality from approval and publish even with legal approve", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Emptyish", description: "Bad quality", proposedPriceCents: 100 },
      r,
    );
    // Header-only CSV → FAIL (no data rows)
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "empty.csv", mimeType: "text/csv", buffer: Buffer.from("col_a,col_b\n") },
      r,
    );
    assert.equal(imported.quality.status, "FAIL");
    assert.equal(imported.dataset?.status, "BLOCKED");

    await submitRightsAttestation(
      "acc_seller",
      dataset.id,
      {
        sourceName: "Internal",
        ownershipAuthority: "Acme",
        collectionMethod: "First-party",
        licenceName: "Custom",
        licenceUrl: null,
        dateCollected: "2026-01-01",
        updateFrequency: "Once",
        intendedResaleRights: "API",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: false,
        derivativeWorksPermitted: true,
        sublicensingPermitted: false,
        containsPersonalData: false,
        sellerAttestationAccepted: true,
        notes: "",
      },
      r,
    );

    const afterApprove = await adminReviewDataset(
      "admin1",
      dataset.id,
      "approve",
      "trying to approve failed quality",
      r,
    );
    // Legal may be APPROVED by admin, but dataset must not become APPROVED/PUBLISHED with FAIL
    assert.notEqual(afterApprove.dataset?.status, "APPROVED");
    assert.notEqual(afterApprove.dataset?.status, "PUBLISHED");

    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "force publish fail quality", r),
      (err: Error & { code?: string }) => err.code === "publish_blocked",
    );

    await assert.rejects(
      () =>
        adminReviewDataset("admin1", dataset.id, "accept_quality_warn", "cannot accept fail as warn", r),
      (err: Error & { code?: string }) => err.code === "quality_warn_required",
    );
  });

  it("records complaints and allows admin takedown without inventing purchase success", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Listed", description: "x", proposedPriceCents: 100 },
      r,
    );
    await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "ok.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\nGamma,SF\n"),
      },
      r,
    );
    await submitRightsAttestation(
      "acc_seller",
      dataset.id,
      {
        sourceName: "Internal",
        ownershipAuthority: "Acme",
        collectionMethod: "First-party",
        licenceName: "Custom",
        licenceUrl: null,
        dateCollected: "2026-01-01",
        updateFrequency: "Once",
        intendedResaleRights: "API",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: false,
        derivativeWorksPermitted: true,
        sublicensingPermitted: false,
        containsPersonalData: false,
        sellerAttestationAccepted: true,
        notes: "",
      },
      r,
    );
    await adminReviewDataset("admin1", dataset.id, "approve", "legal cleared for complaint test", r);
    // PASS quality path — publish
    const pub = await adminReviewDataset("admin1", dataset.id, "publish", "publish for complaint test", r);
    assert.equal(pub.dataset?.status, "PUBLISHED");

    await assert.rejects(
      () => fileDatasetComplaint("acc_buyer", dataset.id, "short", r),
      (err: Error & { code?: string }) => err.code === "reason_required",
    );

    const complaint = await fileDatasetComplaint(
      "acc_buyer",
      dataset.id,
      "Suspected missing redistribution rights for this listing",
      r,
    );
    assert.equal(complaint.complaint.action, "complaint_filed");
    assert.equal(complaint.dataset?.status, "PUBLISHED"); // not auto-removed

    const down = await takedownDataset(
      "admin1",
      dataset.id,
      "Takedown after verified complaint review",
      r,
    );
    assert.equal(down.dataset?.status, "SUSPENDED");
    const audit = await r.repo.listAudit(dataset.id);
    assert.ok(audit.some((a) => a.action === "complaint_filed"));
    assert.ok(audit.some((a) => a.action === "admin_suspend"));
  });

  it("enforces ownership on private download and has no audit mutation API", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Owned", description: "x", proposedPriceCents: 100 },
      r,
    );
    await assert.rejects(
      () => authorizePrivateDownload("acc_other", dataset.id, "upload_x.csv", r),
      (err: Error & { code?: string }) => err.code === "forbidden",
    );
    await assert.rejects(
      () => authorizePrivateDownload("acc_seller", dataset.id, "../escape.csv", r),
      (err: Error & { code?: string }) => err.code === "invalid_path",
    );
    await assert.rejects(
      () => openPrivateUploadStreamForOwner("acc_other", dataset.id, "upload_x.csv", r),
      (err: Error & { code?: string }) => err.code === "forbidden",
    );

    const repo = r.repo as MarketplaceRepository;
    assert.equal(typeof (repo as { updateAudit?: unknown }).updateAudit, "undefined");
    assert.equal(typeof (repo as { deleteAudit?: unknown }).deleteAudit, "undefined");
  });

  it("rejects XLSX as unsupported and never returns storageKey via public views", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Formats", description: "x", proposedPriceCents: 100 },
      r,
    );
    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_seller",
          dataset.id,
          {
            filename: "sheet.xlsx",
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]),
          },
          r,
        ),
      (err: Error & { code?: string }) => err.code === "unsupported_format",
    );

    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "ok.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") },
      r,
    );
    assert.ok(imported.import?.storageKey);
    const pub = publicImportView(imported.import!);
    assert.equal("storageKey" in pub, false);
    assert.equal(pub.id, imported.import!.id);

    assert.throws(
      () =>
        assertFileWithinLimit(
          { size: MARKETPLACE_MAX_UPLOAD_BYTES + 1 } as File,
          MARKETPLACE_MAX_UPLOAD_BYTES,
        ),
      (err: Error & { code?: string }) => err.code === "file_too_large",
    );
  });

  it("keeps unresolved rights from publishing without legal approval", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Rights unclear", description: "Test", proposedPriceCents: 100 },
      r,
    );
    // No email/phone → may PASS quality
    await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "ok.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\nGamma,SF\n"),
      },
      r,
    );

    const explained = explainDatasetState({
      status: "REVIEW_REQUIRED",
      qualityStatus: "PASS",
      legalStatus: "UNRESOLVED",
      qualityWarnAccepted: false,
      rightsUnresolved: ["No supporting evidence documents uploaded."],
    });
    assert.equal(explained.canPublish, false);
    assert.ok(explained.blockers.some((b) => /legal|rights|UNRESOLVED/i.test(b)));

    await assert.rejects(
      () => adminReviewDataset("admin1", dataset.id, "publish", "publish without legal", r),
      (err: Error & { code?: string }) => err.code === "publish_blocked",
    );
  });
});
