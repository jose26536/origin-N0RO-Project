import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { parseCsvStream, parseJsonRecords } from "./csv-import";
import {
  canPublish,
  explainDatasetState,
  nextDatasetStatus,
  qualityGateSatisfied,
  requireAdminReason,
  type AdminReviewAction,
} from "./decision";
import {
  detectKind,
  signatureLooksValid,
  validateUploadMeta,
} from "./file-validation";
import { getMarketplaceRepository } from "./repository";
import { runQualityScan } from "./quality-scanner";
import { adminLegalDecision, runRightsScan } from "./rights-scanner";
import {
  cleanupDatasetFiles,
  deleteUpload,
  MARKETPLACE_MAX_EVIDENCE_BYTES,
  MARKETPLACE_MAX_UPLOAD_BYTES,
  newStorageKey,
  openUploadReadStream,
  readUploadBuffer,
  writeUploadBuffer,
} from "./storage";
import type {
  MarketplaceDataset,
  MarketplaceProfile,
  MarketplaceRepository,
  MarketplaceRole,
  QualityReport,
  RightsAttestation,
  RightsReport,
  VerificationStatus,
} from "./types";

export const DEFAULT_COMMISSION_BPS = 2000; // 20% — transparent config

function nid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

export type MarketplaceDeps = {
  repo?: MarketplaceRepository;
};

function repoOf(deps?: MarketplaceDeps): MarketplaceRepository {
  return deps?.repo ?? getMarketplaceRepository();
}

function statusReasonFor(
  dataset: Pick<
    MarketplaceDataset,
    "status" | "qualityStatus" | "legalStatus" | "qualityWarnAccepted"
  >,
  extras?: { rightsUnresolved?: string[]; qualityNotes?: string[] },
): string {
  const explained = explainDatasetState({
    status: dataset.status,
    qualityStatus: dataset.qualityStatus,
    legalStatus: dataset.legalStatus,
    qualityWarnAccepted: dataset.qualityWarnAccepted,
    rightsUnresolved: extras?.rightsUnresolved,
    qualityNotes: extras?.qualityNotes,
  });
  if (explained.canPublish) return "Ready to publish.";
  const parts = [...explained.blockers, ...explained.requiredActions.map((a) => `Action: ${a}`)];
  return parts.join(" ") || `Status ${dataset.status}.`;
}

export async function upsertMarketplaceProfile(
  accountId: string,
  input: {
    role: MarketplaceRole;
    displayName: string;
    organization: string;
    country: string;
    businessContact: string;
    website?: string | null;
    businessType: string;
  },
  deps?: MarketplaceDeps,
): Promise<MarketplaceProfile> {
  const repo = repoOf(deps);
  const existing = await repo.getProfileByAccount(accountId);
  if (!input.displayName.trim() || !input.organization.trim() || !input.businessContact.trim()) {
    throw Object.assign(new Error("profile_fields_required"), { code: "invalid_profile" });
  }
  return repo.upsertProfile({
    accountId,
    role: input.role,
    displayName: input.displayName.trim().slice(0, 120),
    organization: input.organization.trim().slice(0, 160),
    country: input.country.trim().slice(0, 80),
    businessContact: input.businessContact.trim().slice(0, 160),
    website: input.website?.trim() ? input.website.trim().slice(0, 200) : null,
    businessType: input.businessType.trim().slice(0, 80),
    verificationStatus: existing?.verificationStatus ?? "UNVERIFIED",
  });
}

export async function createDatasetDraft(
  accountId: string,
  input: { title: string; description: string; proposedPriceCents?: number | null },
  deps?: MarketplaceDeps,
): Promise<MarketplaceDataset> {
  const repo = repoOf(deps);
  const profile = await repo.getProfileByAccount(accountId);
  if (!profile || (profile.role !== "seller" && profile.role !== "admin")) {
    throw Object.assign(new Error("seller_role_required"), { code: "forbidden" });
  }
  if (!input.title.trim()) {
    throw Object.assign(new Error("title_required"), { code: "invalid_dataset" });
  }
  const dataset = await repo.createDataset({
    id: nid("mds"),
    ownerAccountId: accountId,
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 4000),
    status: "UPLOADED",
    qualityStatus: "PENDING",
    legalStatus: "PENDING",
    qualityWarnAccepted: false,
    qualityWarnAcceptedAt: null,
    qualityWarnAcceptedBy: null,
    qualityWarnAcceptedReason: null,
    statusReason: "Draft created. Import a CSV or JSON file to begin scanning.",
    proposedPriceCents: input.proposedPriceCents ?? null,
    currency: "USD",
    commissionBps: DEFAULT_COMMISSION_BPS,
    schemaJson: "[]",
    coverageSummary: "",
    limitations: "",
    attributionNotice: "",
    independentlyVerifiedFields: false,
    rights: null,
    rowCount: null,
  });
  await repo.appendAudit({
    datasetId: dataset.id,
    actorAccountId: accountId,
    action: "dataset_created",
    reason: "Seller created draft dataset",
    fromStatus: null,
    toStatus: "UPLOADED",
  });
  return dataset;
}

export async function assertDatasetOwner(
  accountId: string,
  datasetId: string,
  deps?: MarketplaceDeps,
): Promise<MarketplaceDataset> {
  const dataset = await repoOf(deps).getDataset(datasetId);
  if (!dataset) throw Object.assign(new Error("not_found"), { code: "not_found" });
  if (dataset.ownerAccountId !== accountId) {
    throw Object.assign(new Error("forbidden"), { code: "forbidden" });
  }
  return dataset;
}

/**
 * Raw file access: owner only. Buyers never receive raw rows while purchase is disabled.
 * Callers must not expose storage keys to unauthorized clients.
 */
export async function authorizePrivateDownload(
  accountId: string,
  datasetId: string,
  storageKey: string,
  deps?: MarketplaceDeps,
): Promise<{ dataset: MarketplaceDataset; allowed: true }> {
  const dataset = await assertDatasetOwner(accountId, datasetId, deps);
  if (!storageKey || storageKey.includes("..") || storageKey.includes("/") || storageKey.includes("\\")) {
    throw Object.assign(new Error("invalid_path"), { code: "invalid_path" });
  }
  return { dataset, allowed: true };
}

export async function importDatasetFile(
  accountId: string,
  datasetId: string,
  file: { filename: string; mimeType: string; buffer: Buffer },
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);

  const meta = validateUploadMeta({
    filename: file.filename,
    mimeType: file.mimeType,
    byteSize: file.buffer.length,
    maxBytes: MARKETPLACE_MAX_UPLOAD_BYTES,
    allowed: ["csv", "json", "xlsx"],
  });
  if (!meta.ok) throw Object.assign(new Error(meta.message), { code: meta.code });

  if (meta.kind === "xlsx") {
    throw Object.assign(
      new Error("XLSX accepted as format intent; convert to CSV for scanning in this slice."),
      { code: "xlsx_convert_required" },
    );
  }
  if (!signatureLooksValid(meta.kind, file.buffer)) {
    throw Object.assign(new Error("File signature does not match extension."), { code: "bad_signature" });
  }

  const storageKey = newStorageKey("upload", detectKind(meta.filename) || "bin");
  await writeUploadBuffer(accountId, datasetId, storageKey, file.buffer, MARKETPLACE_MAX_UPLOAD_BYTES);

  const imp = await repo.createImport({
    id: nid("mimp"),
    datasetId,
    ownerAccountId: accountId,
    status: "RUNNING",
    originalFilename: meta.filename,
    mimeType: file.mimeType || "application/octet-stream",
    byteSize: file.buffer.length,
    storageKey,
    estimatedRows: null,
    processedRows: 0,
    errorMessage: null,
    fieldMappingJson: "{}",
  });

  try {
    await repo.updateDataset(datasetId, {
      status: "SCANNING",
      // Re-import invalidates prior WARN acceptance — new scan must be re-reviewed.
      qualityWarnAccepted: false,
      qualityWarnAcceptedAt: null,
      qualityWarnAcceptedBy: null,
      qualityWarnAcceptedReason: null,
      statusReason: "Scanning import…",
    });
    const parsed =
      meta.kind === "json"
        ? parseJsonRecords(file.buffer)
        : await parseCsvStream(Readable.from(file.buffer));

    await repo.updateImport(imp.id, {
      status: "SUCCEEDED",
      estimatedRows: parsed.rowCount,
      processedRows: parsed.rowCount,
      fieldMappingJson: JSON.stringify(
        Object.fromEntries(parsed.headers.map((h) => [h, h])),
      ),
    });

    const quality = runQualityScan(datasetId, parsed);
    await repo.saveQualityReport(quality);

    const dataset = await repo.getDataset(datasetId);
    const evidence = await repo.listEvidence(datasetId);
    const rightsReport = runRightsScan({
      datasetId,
      rights: dataset?.rights ?? null,
      quality,
      evidenceCount: evidence.length,
    });
    await repo.saveRightsReport(rightsReport);

    const highRiskBlocked =
      rightsReport.status === "REJECTED" ||
      rightsReport.highRiskFlags.some((f) => /not permitted/i.test(f));

    const next = nextDatasetStatus({
      current: "SCANNING",
      qualityStatus: quality.status,
      legalStatus: rightsReport.status,
      highRiskBlocked,
      qualityWarnAccepted: false,
    });

    const statusReason = statusReasonFor(
      {
        status: next,
        qualityStatus: quality.status,
        legalStatus: rightsReport.status,
        qualityWarnAccepted: false,
      },
      {
        rightsUnresolved: rightsReport.unresolvedQuestions,
        qualityNotes: quality.notes,
      },
    );

    const updated = await repo.updateDataset(datasetId, {
      status: next,
      qualityStatus: quality.status,
      legalStatus: rightsReport.status,
      qualityWarnAccepted: false,
      qualityWarnAcceptedAt: null,
      qualityWarnAcceptedBy: null,
      qualityWarnAcceptedReason: null,
      statusReason,
      rowCount: parsed.rowCount,
      schemaJson: JSON.stringify(quality.columns.map((c) => ({ name: c.name, type: c.inferredType }))),
      coverageSummary: `${parsed.rowCount} rows · ${quality.columnCount} columns`,
      limitations: quality.notes.join(" "),
    });

    await repo.appendAudit({
      datasetId,
      actorAccountId: accountId,
      action: "import_scanned",
      reason: `Import scanned; quality=${quality.status}; legal=${rightsReport.status}`,
      fromStatus: "SCANNING",
      toStatus: next,
    });

    return {
      import: await repo.getImport(imp.id),
      dataset: updated,
      quality,
      rights: rightsReport,
      gate: explainDatasetState({
        status: next,
        qualityStatus: quality.status,
        legalStatus: rightsReport.status,
        qualityWarnAccepted: false,
        rightsUnresolved: rightsReport.unresolvedQuestions,
        qualityNotes: quality.notes,
      }),
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "import_failed";
    // Safe message — do not leak absolute paths.
    const safe = message.replace(/\/[^\s]+/g, "[path]");
    await repo.updateImport(imp.id, { status: "FAILED", errorMessage: safe.slice(0, 400) });
    await deleteUpload(accountId, datasetId, storageKey).catch(() => undefined);
    await repo.updateDataset(datasetId, {
      status: "UPLOADED",
      statusReason: `Import failed: ${safe.slice(0, 200)}. You may retry with a valid CSV or JSON file.`,
    });
    await repo.appendAudit({
      datasetId,
      actorAccountId: accountId,
      action: "import_failed",
      reason: safe.slice(0, 400),
      fromStatus: "SCANNING",
      toStatus: "UPLOADED",
    });
    throw Object.assign(e instanceof Error ? e : new Error(safe), {
      code: (e as { code?: string }).code || "import_failed",
      message: safe,
    });
  }
}

export async function cancelImport(
  accountId: string,
  datasetId: string,
  importId: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  const imp = await repo.getImport(importId);
  if (!imp || imp.datasetId !== datasetId) {
    throw Object.assign(new Error("not_found"), { code: "not_found" });
  }
  if (imp.status === "SUCCEEDED") {
    throw Object.assign(new Error("import_already_succeeded"), { code: "conflict" });
  }
  await repo.updateImport(importId, { status: "CANCELLED", errorMessage: "Cancelled by owner" });
  await deleteUpload(accountId, datasetId, imp.storageKey).catch(() => undefined);
  const dataset = await repo.getDataset(datasetId);
  if (dataset?.status === "SCANNING") {
    await repo.updateDataset(datasetId, {
      status: "UPLOADED",
      statusReason: "Import cancelled. You may retry upload.",
    });
  }
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "import_cancelled",
    reason: importId,
    fromStatus: dataset?.status ?? null,
    toStatus: "UPLOADED",
  });
  return repo.getImport(importId);
}

export async function submitRightsAttestation(
  accountId: string,
  datasetId: string,
  rights: RightsAttestation,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  if (!rights.sellerAttestationAccepted) {
    throw Object.assign(new Error("attestation_required"), { code: "attestation_required" });
  }
  const required = [
    rights.sourceName,
    rights.ownershipAuthority,
    rights.collectionMethod,
    rights.licenceName,
    rights.dateCollected,
    rights.updateFrequency,
    rights.intendedResaleRights,
  ];
  if (required.some((v) => !String(v || "").trim())) {
    throw Object.assign(new Error("rights_fields_required"), { code: "invalid_rights" });
  }
  const attributionNotice =
    rights.attributionRequired
      ? `Attribution required: ${rights.sourceName} (${rights.licenceName}).`
      : `Source disclosed by seller: ${rights.sourceName}.`;

  await repo.updateDataset(datasetId, {
    rights,
    attributionNotice,
    legalStatus: "SELLER_CLAIMED",
  });

  const quality = await repo.getQualityReport(datasetId);
  const evidence = await repo.listEvidence(datasetId);
  const rightsReport = runRightsScan({
    datasetId,
    rights,
    quality,
    evidenceCount: evidence.length,
  });
  await repo.saveRightsReport(rightsReport);

  const dataset = await repo.getDataset(datasetId);
  const qualityWarnAccepted = dataset?.qualityWarnAccepted ?? false;
  const next = nextDatasetStatus({
    current: "REVIEW_REQUIRED",
    qualityStatus: quality?.status ?? "PENDING",
    legalStatus: rightsReport.status,
    highRiskBlocked: rightsReport.status === "REJECTED",
    qualityWarnAccepted,
  });
  // Seller attestation never auto-approves legal status; FAIL quality stays blocked.
  let status: MarketplaceDataset["status"] =
    dataset?.status === "PUBLISHED" || dataset?.status === "APPROVED"
      ? "REVIEW_REQUIRED" // rights changed after approval — force re-review
      : dataset?.status === "UPLOADED" && !quality
        ? "UPLOADED"
        : next;
  if (quality?.status === "FAIL" || rightsReport.status === "REJECTED") {
    status = "BLOCKED";
  }

  const statusReason = statusReasonFor(
    {
      status,
      qualityStatus: quality?.status ?? "PENDING",
      legalStatus: rightsReport.status,
      qualityWarnAccepted,
    },
    { rightsUnresolved: rightsReport.unresolvedQuestions, qualityNotes: quality?.notes },
  );

  const updated = await repo.updateDataset(datasetId, {
    legalStatus: rightsReport.status,
    status,
    statusReason,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "rights_attestation_submitted",
    reason: "Seller submitted source/licence attestation (claims only — not confirmed rights)",
    fromStatus: dataset?.status ?? null,
    toStatus: updated?.status ?? null,
  });
  return {
    dataset: updated,
    rights: rightsReport,
    gate: explainDatasetState({
      status: updated?.status ?? status,
      qualityStatus: quality?.status ?? "PENDING",
      legalStatus: rightsReport.status,
      qualityWarnAccepted,
      rightsUnresolved: rightsReport.unresolvedQuestions,
    }),
  };
}

export async function uploadEvidence(
  accountId: string,
  datasetId: string,
  file: { filename: string; mimeType: string; buffer: Buffer; label: string },
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  const meta = validateUploadMeta({
    filename: file.filename,
    mimeType: file.mimeType,
    byteSize: file.buffer.length,
    maxBytes: MARKETPLACE_MAX_EVIDENCE_BYTES,
    allowed: ["pdf", "txt", "csv", "json"],
  });
  if (!meta.ok) throw Object.assign(new Error(meta.message), { code: meta.code });
  if (!signatureLooksValid(meta.kind, file.buffer)) {
    throw Object.assign(new Error("bad_signature"), { code: "bad_signature" });
  }
  const storageKey = newStorageKey("evidence", meta.kind);
  await writeUploadBuffer(accountId, datasetId, storageKey, file.buffer, MARKETPLACE_MAX_EVIDENCE_BYTES);
  const row = await repo.addEvidence({
    datasetId,
    ownerAccountId: accountId,
    label: file.label.trim().slice(0, 120) || "evidence",
    originalFilename: meta.filename,
    mimeType: file.mimeType || "application/octet-stream",
    byteSize: file.buffer.length,
    storageKey,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "evidence_uploaded",
    reason: row.label,
    fromStatus: null,
    toStatus: null,
  });
  // Evidence upload does not confirm rights — re-scan to EVIDENCE_REVIEW / UNRESOLVED.
  const dataset = await repo.getDataset(datasetId);
  const quality = await repo.getQualityReport(datasetId);
  const evidence = await repo.listEvidence(datasetId);
  const rightsReport = runRightsScan({
    datasetId,
    rights: dataset?.rights ?? null,
    quality,
    evidenceCount: evidence.length,
  });
  await repo.saveRightsReport(rightsReport);
  if (dataset && dataset.legalStatus !== "APPROVED" && dataset.legalStatus !== "REJECTED") {
    await repo.updateDataset(datasetId, {
      legalStatus: rightsReport.status,
      status: "REVIEW_REQUIRED",
      statusReason: statusReasonFor(
        {
          status: "REVIEW_REQUIRED",
          qualityStatus: quality?.status ?? dataset.qualityStatus,
          legalStatus: rightsReport.status,
          qualityWarnAccepted: dataset.qualityWarnAccepted,
        },
        { rightsUnresolved: rightsReport.unresolvedQuestions },
      ),
    });
  }
  return row;
}

export async function adminReviewDataset(
  adminAccountId: string,
  datasetId: string,
  action: AdminReviewAction,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset) throw Object.assign(new Error("not_found"), { code: "not_found" });

  const auditedReason = requireAdminReason(reason);

  const quality = (await repo.getQualityReport(datasetId)) as QualityReport | null;
  let rights = (await repo.getRightsReport(datasetId)) as RightsReport | null;
  let qualityWarnAccepted = dataset.qualityWarnAccepted;
  let qualityWarnAcceptedAt = dataset.qualityWarnAcceptedAt;
  let qualityWarnAcceptedBy = dataset.qualityWarnAcceptedBy;
  let qualityWarnAcceptedReason = dataset.qualityWarnAcceptedReason;

  if (action === "accept_quality_warn") {
    if ((quality?.status ?? dataset.qualityStatus) !== "WARN") {
      throw Object.assign(new Error("quality_warn_required"), {
        code: "quality_warn_required",
        message: "accept_quality_warn only applies when qualityStatus is WARN.",
      });
    }
    qualityWarnAccepted = true;
    qualityWarnAcceptedAt = new Date().toISOString();
    qualityWarnAcceptedBy = adminAccountId;
    qualityWarnAcceptedReason = auditedReason;
  }

  if (action === "approve" || action === "reject" || action === "request_evidence") {
    if (!rights) {
      rights = runRightsScan({
        datasetId,
        rights: dataset.rights,
        quality,
        evidenceCount: (await repo.listEvidence(datasetId)).length,
      });
    }
    // Legal decision only — never implies quality WARN acceptance.
    rights = adminLegalDecision(rights, action, auditedReason);
    await repo.saveRightsReport(rights);
  }

  const qualityStatus = quality?.status ?? dataset.qualityStatus;
  const legalStatus = rights?.status ?? dataset.legalStatus;

  if (action === "publish") {
    const ok = canPublish({
      qualityStatus,
      legalStatus,
      status: dataset.status,
      qualityWarnAccepted,
    });
    if (!ok) {
      throw Object.assign(
        new Error(
          statusReasonFor(
            { status: dataset.status, qualityStatus, legalStatus, qualityWarnAccepted },
            { rightsUnresolved: rights?.unresolvedQuestions, qualityNotes: quality?.notes },
          ),
        ),
        { code: "publish_blocked" },
      );
    }
  }

  const next = nextDatasetStatus({
    current: dataset.status,
    qualityStatus,
    legalStatus,
    highRiskBlocked: legalStatus === "REJECTED",
    qualityWarnAccepted,
    adminAction: action,
  });

  if (action === "publish" && next !== "PUBLISHED") {
    throw Object.assign(new Error("publish_blocked"), { code: "publish_blocked" });
  }

  // Defense: never allow APPROVED/PUBLISHED when quality FAIL or legal not APPROVED.
  if (
    (next === "APPROVED" || next === "PUBLISHED") &&
    (!qualityGateSatisfied(qualityStatus, qualityWarnAccepted) || legalStatus !== "APPROVED")
  ) {
    throw Object.assign(new Error("gate_integrity_violation"), { code: "publish_blocked" });
  }

  const statusReason = statusReasonFor(
    { status: next, qualityStatus, legalStatus, qualityWarnAccepted },
    { rightsUnresolved: rights?.unresolvedQuestions, qualityNotes: quality?.notes },
  );

  const updated = await repo.updateDataset(datasetId, {
    status: next,
    qualityStatus,
    legalStatus,
    qualityWarnAccepted,
    qualityWarnAcceptedAt,
    qualityWarnAcceptedBy,
    qualityWarnAcceptedReason,
    statusReason,
    publishedAt: next === "PUBLISHED" ? new Date().toISOString() : dataset.publishedAt,
  });

  await repo.appendAudit({
    datasetId,
    actorAccountId: adminAccountId,
    action: `admin_${action}`,
    reason: auditedReason,
    fromStatus: dataset.status,
    toStatus: next,
  });

  return {
    dataset: updated,
    rights,
    quality,
    gate: explainDatasetState({
      status: next,
      qualityStatus,
      legalStatus,
      qualityWarnAccepted,
      rightsUnresolved: rights?.unresolvedQuestions,
      qualityNotes: quality?.notes,
    }),
  };
}

export async function setSellerVerification(
  adminAccountId: string,
  sellerAccountId: string,
  status: VerificationStatus,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const auditedReason = requireAdminReason(reason);
  const profile = await repo.getProfileByAccount(sellerAccountId);
  if (!profile) throw Object.assign(new Error("not_found"), { code: "not_found" });
  const updated = await repo.upsertProfile({ ...profile, verificationStatus: status });
  await repo.appendAudit({
    datasetId: null,
    actorAccountId: adminAccountId,
    action: "seller_verification",
    reason: `${sellerAccountId}:${status}:${auditedReason}`,
    fromStatus: profile.verificationStatus,
    toStatus: status,
  });
  return updated;
}

export async function attemptPurchase(
  buyerAccountId: string,
  datasetId: string,
  termsAccepted: boolean,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset || dataset.status !== "PUBLISHED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }
  if (!termsAccepted) {
    throw Object.assign(new Error("terms_required"), { code: "terms_required" });
  }
  // Never claim purchase success — live payments disabled in this milestone.
  const intent = await repo.createPurchaseIntent({
    datasetId,
    buyerAccountId,
    status: "DISABLED",
    termsAcceptedAt: new Date().toISOString(),
    amountCents: dataset.proposedPriceCents,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: buyerAccountId,
    action: "purchase_attempt_disabled",
    reason: "Live payments disabled; purchase not completed",
    fromStatus: dataset.status,
    toStatus: dataset.status,
  });
  return intent;
}

/**
 * Buyer/authenticated complaint against a published listing.
 * Append-only audit; does not auto-unpublish. Admin may suspend/unpublish afterward.
 */
export async function fileDatasetComplaint(
  reporterAccountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset || (dataset.status !== "PUBLISHED" && dataset.status !== "SUSPENDED")) {
    throw Object.assign(new Error("not_found"), { code: "not_found" });
  }
  const auditedReason = requireAdminReason(reason); // same min length for complaints
  const event = await repo.appendAudit({
    datasetId,
    actorAccountId: reporterAccountId,
    action: "complaint_filed",
    reason: auditedReason,
    fromStatus: dataset.status,
    toStatus: dataset.status,
  });
  // Surface for admin queue readers without changing publication automatically.
  await repo.updateDataset(datasetId, {
    statusReason: `Complaint filed: ${auditedReason.slice(0, 200)}`,
  });
  return { complaint: event, dataset: await repo.getDataset(datasetId) };
}

/**
 * Admin takedown: suspend a published dataset with a documented reason (complaint-driven or proactive).
 */
export async function takedownDataset(
  adminAccountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  return adminReviewDataset(adminAccountId, datasetId, "suspend", reason, deps);
}

/** Buyer download/API access — always denied while purchases are disabled. */
export async function authorizeBuyerDatasetAccess(
  buyerAccountId: string,
  datasetId: string,
  deps?: MarketplaceDeps,
): Promise<never> {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset || dataset.status !== "PUBLISHED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }
  void buyerAccountId;
  throw Object.assign(new Error("download_requires_completed_purchase"), {
    code: "purchase_required",
    message: "Raw dataset access requires a completed purchase. Live payments are disabled.",
  });
}

export function publicListingView(dataset: MarketplaceDataset, quality: QualityReport | null) {
  return {
    id: dataset.id,
    title: dataset.title,
    description: dataset.description,
    status: dataset.status,
    qualityStatus: dataset.qualityStatus,
    legalStatus: dataset.legalStatus,
    proposedPriceCents: dataset.proposedPriceCents,
    currency: dataset.currency,
    commissionBps: dataset.commissionBps,
    coverageSummary: dataset.coverageSummary,
    limitations: dataset.limitations,
    attributionNotice: dataset.attributionNotice,
    independentlyVerifiedFields: false as const,
    schema: JSON.parse(dataset.schemaJson || "[]"),
    rowCount: dataset.rowCount,
    publishedAt: dataset.publishedAt,
    preview: quality
      ? {
          score: quality.score,
          columns: quality.columns.map((c) => ({
            name: c.name,
            inferredType: c.inferredType,
            samplesRedacted: c.samplesRedacted,
          })),
        }
      : null,
    licence: dataset.rights
      ? {
          name: dataset.rights.licenceName,
          url: dataset.rights.licenceUrl,
          attributionRequired: dataset.rights.attributionRequired,
          sourceName: dataset.rights.sourceName,
          dateCollected: dataset.rights.dateCollected,
          updateFrequency: dataset.rights.updateFrequency,
        }
      : null,
  };
}

export async function readPrivateUploadForOwner(
  accountId: string,
  datasetId: string,
  storageKey: string,
  deps?: MarketplaceDeps,
) {
  await authorizePrivateDownload(accountId, datasetId, storageKey, deps);
  return readUploadBuffer(accountId, datasetId, storageKey);
}

export function openPrivateUploadStreamForOwner(
  accountId: string,
  datasetId: string,
  storageKey: string,
) {
  return openUploadReadStream(accountId, datasetId, storageKey);
}

export async function abandonDatasetCleanup(
  accountId: string,
  datasetId: string,
  deps?: MarketplaceDeps,
) {
  await assertDatasetOwner(accountId, datasetId, deps);
  await cleanupDatasetFiles(accountId, datasetId);
  await repoOf(deps).appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "files_cleaned",
    reason: "Owner requested cleanup of private upload files",
    fromStatus: null,
    toStatus: null,
  });
}
