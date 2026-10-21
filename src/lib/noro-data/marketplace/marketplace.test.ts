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
  downloadPurchasedDataset,
  fileDatasetComplaint,
  importDatasetFile,
  importDatasetFromApiSource,
  marketplaceRevenueSharePolicy,
  openPrivateUploadStreamForOwner,
  ownerAcceptQualityReport,
  ownerRejectQualityReport,
  publicListingView,
  searchPurchasedRecords,
  submitRightsAttestation,
  takedownDataset,
  updateDatasetProductListing,
  upsertMarketplaceProfile,
  DEFAULT_COMMISSION_BPS,
} from "./service";
import { runMarketplaceAgentPipeline } from "./agent-pipeline";
import { EXAMPLE_REVENUE_SHARE, MARKETPLACE_AGENTS } from "./types";
import type { MarketplaceRepository } from "./types";
import ExcelJS from "exceljs";
import { marketplacePurchasesEnabled } from "./commerce";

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

describe("marketplace agent pipeline", () => {
  it("runs all six agents and shrinks duplicates while keeping a modification log", () => {
    const parsed = {
      headers: ["company", "email", "phone", "website"],
      rows: [
        { company: "acme llc", email: "Ops@Acme.Example", phone: "5551112222", website: "https://www.acme.example" },
        { company: "Acme LLC", email: "ops@acme.example", phone: "+1 555 111 2222", website: "https://acme.example" },
        { company: "Beta Inc", email: "hi@beta.example", phone: "+1 555 333 4444", website: "beta.example" },
      ],
      rowCount: 3,
      truncated: false,
      errors: [] as string[],
    };
    const { pipeline, processed } = runMarketplaceAgentPipeline({
      datasetId: "mds_fixture",
      version: 1,
      parsed,
      enrichmentAllowed: true,
      proposedPriceCents: 10000,
      licenceName: "Commercial",
    });
    assert.equal(pipeline.agents.length, 6);
    assert.equal(pipeline.agents[0]?.id, "data_inspector");
    assert.equal(pipeline.agents[5]?.id, "data_product_builder");
    assert.ok(pipeline.processedRowCount < pipeline.originalRowCount);
    assert.ok(pipeline.duplicatesRemoved + (pipeline.agents.find((a) => a.id === "entity_resolution")?.metrics.entitiesMerged as number) >= 1);
    assert.ok(pipeline.modificationLog.length > 0);
    assert.ok(pipeline.enrichmentAdded >= 1);
    assert.equal(pipeline.product.commissionBps, EXAMPLE_REVENUE_SHARE.noroBps);
    assert.equal(pipeline.product.ownerShareBps, EXAMPLE_REVENUE_SHARE.ownerBps);
    assert.ok(processed.headers.includes("_noro_domain_found"));
    assert.ok(Object.keys(MARKETPLACE_AGENTS).length === 6);
  });

  it("documents example revenue share and API attribution rule", () => {
    assert.equal(DEFAULT_COMMISSION_BPS, 1500);
    const policy = marketplaceRevenueSharePolicy();
    assert.equal(policy.ownerUsd, 85);
    assert.equal(policy.noroUsd, 15);
    assert.match(policy.apiSubscriptionRule, /attributable/i);
  });

  it("imports from a public API JSON source with SSRF protection", async () => {
    const { fetchMarketplaceApiSource } = await import("./api-source");
    const payload = JSON.stringify([
      { company: "Gamma", email: "g@gamma.example" },
      { company: "Delta", email: "d@delta.example" },
    ]);
    const fetched = await fetchMarketplaceApiSource(
      { url: "https://example.com/data.json", format: "json" },
      async () =>
        new Response(payload, { status: 200, headers: { "content-type": "application/json" } }),
    );
    assert.equal(fetched.parsed.rowCount, 2);
    assert.match(fetched.filename, /api_example\.com/);

    resetMemoryMarketplaceRepository();
    process.env.NORO_DATA_ROOT = `/tmp/noro-marketplace-api-${Date.now()}`;
    const r = { repo: getMemoryMarketplaceRepository() };
    await upsertMarketplaceProfile(
      "acc_seller",
      {
        role: "seller",
        displayName: "Seller",
        organization: "Org",
        country: "US",
        businessContact: "s@example.com",
        businessType: "data_provider",
      },
      r,
    );
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "API feed", description: "from api", proposedPriceCents: 1000 },
      r,
    );
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(payload, {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      const imported = await importDatasetFromApiSource(
        "acc_seller",
        dataset.id,
        { url: "https://example.com/feed.json", format: "json" },
        r,
      );
      assert.equal(imported.apiSource?.rowCount, 2);
      assert.ok(imported.pipeline);
    } finally {
      globalThis.fetch = originalFetch;
    }

    await assert.rejects(
      () =>
        fetchMarketplaceApiSource(
          { url: "http://127.0.0.1/secret" },
          async () => new Response("nope"),
        ),
      /http|private|not allowed/i,
    );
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

  it("owner onboarding + pipeline + accept quality + product listing", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      {
        title: "Companies FR",
        description: "B2B companies",
        proposedPriceCents: 10000,
        onboarding: {
          represents: "French B2B company directory",
          origin: "Internal CRM export",
          hasShareSellRights: true,
          licenceName: "N0RO commercial v1",
          apiConnectionRequested: false,
        },
      },
      r,
    );
    assert.match(dataset.description, /French B2B/);
    assert.equal(dataset.commissionBps, 1500);
    assert.ok(dataset.rights?.sourceName);

    const csv =
      "company,email,phone,website\nAcme,ops@acme.example,+15551112222,https://acme.example\nAcme,ops@acme.example,+15551112222,https://acme.example\nBeta,hi@beta.example,+15553334444,https://beta.example\n";
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      { filename: "companies.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
      r,
    );
    assert.ok(imported.pipeline);
    assert.equal(imported.pipeline.agents.length, 6);
    assert.equal(imported.pipeline.originalRowCount, 3);
    assert.ok(imported.pipeline.processedRowCount <= 2);
    assert.equal(imported.pipeline.ownerDecision, "PENDING");
    assert.ok(imported.pipeline.processedStorageKey);
    assert.ok(imported.product);

    const accepted = await ownerAcceptQualityReport("acc_seller", dataset.id, r);
    assert.equal(accepted.pipeline.ownerDecision, "ACCEPTED");
    assert.equal(accepted.product.ownerAcceptedQuality, true);

    const listing = await updateDatasetProductListing(
      "acc_seller",
      dataset.id,
      {
        priceCents: 10000,
        pricingModel: "subscription",
        deliveryModes: ["csv_download", "api"],
        licenceName: "N0RO commercial v1",
      },
      r,
    );
    assert.equal(listing.product.pricingModel, "subscription");
    assert.deepEqual(listing.product.deliveryModes, ["csv_download", "api"]);
    assert.equal(listing.dataset?.proposedPriceCents, 10000);

    const rejected = await ownerRejectQualityReport(
      "acc_seller",
      dataset.id,
      "Need cleaner phones before publish",
      r,
    );
    assert.equal(rejected.pipeline.ownerDecision, "REJECTED_REPROCESS");
    assert.equal(rejected.dataset?.status, "UPLOADED");
  });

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
    assert.equal(marketplacePurchasesEnabled(), true);
    const intent = await attemptPurchase("acc_buyer", dataset.id, true, r);
    assert.equal(intent.status, "COMPLETED");

    const access = await authorizeBuyerDatasetAccess("acc_buyer", dataset.id, r);
    assert.equal(access.asOwner, false);
    assert.ok(access.purchase);

    const dl = await downloadPurchasedDataset("acc_buyer", dataset.id, "csv", r);
    assert.match(dl.filename, /\.csv$/);
    assert.ok(dl.body.includes("company") || dl.body.includes("email"));

    const api = await searchPurchasedRecords("acc_buyer", dataset.id, { q: "acme", limit: 10 }, r);
    assert.ok(api.totalMatched >= 1);
    assert.equal(api.attribution.datasetId, dataset.id);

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

  it("imports XLSX and never returns storageKey via public views", async () => {
    const r = await seedSeller();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Formats", description: "x", proposedPriceCents: 100 },
      r,
    );
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("data");
    sheet.addRow(["company", "email"]);
    sheet.addRow(["Acme", "ops@acme.example"]);
    sheet.addRow(["Beta", "hi@beta.example"]);
    const xbuf = Buffer.from(await wb.xlsx.writeBuffer());
    const xImported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "sheet.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: xbuf,
      },
      r,
    );
    assert.ok(xImported.pipeline);
    assert.equal(xImported.pipeline.originalRowCount, 2);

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
