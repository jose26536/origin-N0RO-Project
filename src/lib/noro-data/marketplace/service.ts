import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { parseCsvStream, parseJsonRecords } from "./csv-import";
import { canPublish, nextDatasetStatus } from "./decision";
import {
  detectKind,
  signatureLooksValid,
  validateUploadMeta,
} from "./file-validation";
import { getMemoryMarketplaceRepository } from "./memory-repository";
import { runQualityScan } from "./quality-scanner";
import { adminLegalDecision, runRightsScan } from "./rights-scanner";
import {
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
  return deps?.repo ?? getMemoryMarketplaceRepository();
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
  const dataset = await repo.createDataset({
    id: nid("mds"),
    ownerAccountId: accountId,
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 4000),
    status: "UPLOADED",
    qualityStatus: "PENDING",
    legalStatus: "PENDING",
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
    await repo.updateDataset(datasetId, { status: "SCANNING" });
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
    });

    const updated = await repo.updateDataset(datasetId, {
      status: next,
      qualityStatus: quality.status,
      legalStatus: rightsReport.status,
      rowCount: parsed.rowCount,
      schemaJson: JSON.stringify(quality.columns.map((c) => ({ name: c.name, type: c.inferredType }))),
      coverageSummary: `${parsed.rowCount} rows · ${quality.columnCount} columns`,
      limitations: quality.notes.join(" "),
    });

    await repo.appendAudit({
      datasetId,
      actorAccountId: accountId,
      action: "import_scanned",
      reason: `Import ${imp.id} scanned; quality=${quality.status}; legal=${rightsReport.status}`,
      fromStatus: "SCANNING",
      toStatus: next,
    });

    return { import: await repo.getImport(imp.id), dataset: updated, quality, rights: rightsReport };
  } catch (e) {
    const message = e instanceof Error ? e.message : "import_failed";
    await repo.updateImport(imp.id, { status: "FAILED", errorMessage: message });
    await deleteUpload(accountId, datasetId, storageKey).catch(() => undefined);
    await repo.updateDataset(datasetId, { status: "UPLOADED" });
    await repo.appendAudit({
      datasetId,
      actorAccountId: accountId,
      action: "import_failed",
      reason: message,
      fromStatus: "SCANNING",
      toStatus: "UPLOADED",
    });
    throw e;
  }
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
  const next = nextDatasetStatus({
    current: dataset?.status === "PUBLISHED" ? "APPROVED" : dataset?.status === "SCANNING" ? "SCANNING" : "REVIEW_REQUIRED",
    qualityStatus: quality?.status ?? "PENDING",
    legalStatus: rightsReport.status,
    highRiskBlocked: rightsReport.status === "REJECTED",
  });
  const updated = await repo.updateDataset(datasetId, {
    legalStatus: rightsReport.status,
    status: dataset?.status === "UPLOADED" && !quality ? "UPLOADED" : next,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "rights_attestation_submitted",
    reason: "Seller submitted source/licence attestation",
    fromStatus: dataset?.status ?? null,
    toStatus: updated?.status ?? null,
  });
  return { dataset: updated, rights: rightsReport };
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
  return row;
}

export async function adminReviewDataset(
  adminAccountId: string,
  datasetId: string,
  action: "approve" | "reject" | "request_evidence" | "publish" | "suspend" | "unpublish",
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset) throw Object.assign(new Error("not_found"), { code: "not_found" });

  let quality = (await repo.getQualityReport(datasetId)) as QualityReport | null;
  let rights = (await repo.getRightsReport(datasetId)) as RightsReport | null;

  if (action === "approve" || action === "reject" || action === "request_evidence") {
    if (!rights) {
      rights = runRightsScan({
        datasetId,
        rights: dataset.rights,
        quality,
        evidenceCount: (await repo.listEvidence(datasetId)).length,
      });
    }
    rights = adminLegalDecision(rights, action, reason);
    await repo.saveRightsReport(rights);
  }

  const qualityStatus = quality?.status ?? dataset.qualityStatus;
  const legalStatus = rights?.status ?? dataset.legalStatus;

  if (action === "publish" && !canPublish(qualityStatus, legalStatus, dataset.status)) {
    throw Object.assign(new Error("publish_requires_quality_pass_and_legal_approved"), {
      code: "publish_blocked",
    });
  }

  const next = nextDatasetStatus({
    current: dataset.status,
    qualityStatus,
    legalStatus,
    highRiskBlocked: legalStatus === "REJECTED",
    adminAction: action,
  });

  if (action === "publish" && next !== "PUBLISHED") {
    throw Object.assign(new Error("publish_blocked"), { code: "publish_blocked" });
  }

  const updated = await repo.updateDataset(datasetId, {
    status: next,
    qualityStatus,
    legalStatus,
    publishedAt: next === "PUBLISHED" ? new Date().toISOString() : dataset.publishedAt,
  });

  await repo.appendAudit({
    datasetId,
    actorAccountId: adminAccountId,
    action: `admin_${action}`,
    reason: reason.trim().slice(0, 500) || action,
    fromStatus: dataset.status,
    toStatus: next,
  });

  return { dataset: updated, rights, quality };
}

export async function setSellerVerification(
  adminAccountId: string,
  sellerAccountId: string,
  status: VerificationStatus,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const profile = await repo.getProfileByAccount(sellerAccountId);
  if (!profile) throw Object.assign(new Error("not_found"), { code: "not_found" });
  const updated = await repo.upsertProfile({ ...profile, verificationStatus: status });
  await repo.appendAudit({
    datasetId: "profile",
    actorAccountId: adminAccountId,
    action: "seller_verification",
    reason: `${sellerAccountId}:${status}:${reason}`,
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
  await assertDatasetOwner(accountId, datasetId, deps);
  return readUploadBuffer(accountId, datasetId, storageKey);
}

export function openPrivateUploadStreamForOwner(
  accountId: string,
  datasetId: string,
  storageKey: string,
) {
  return openUploadReadStream(accountId, datasetId, storageKey);
}
