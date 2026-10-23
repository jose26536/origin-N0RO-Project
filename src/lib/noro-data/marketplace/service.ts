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
import { runMarketplaceAgentPipeline, rowsToCsv } from "./agent-pipeline";
import { fetchMarketplaceApiSource } from "./api-source";
import {
  marketplacePurchaseMode,
  marketplacePurchasesEnabled,
  marketplaceTestCheckoutAllowed,
} from "./commerce";
import {
  createMarketplaceCheckoutSession,
  marketplaceStripeSecretKey,
} from "./stripe-checkout";
import { calculateCommissionSplit, computeSellerBalance } from "./ledger-balance";
import {
  assertSellerQuota,
  isSellerAllowlisted,
  MARKETPLACE_IMPORT_RATE_LIMIT,
  MARKETPLACE_IMPORT_RATE_WINDOW_MS,
  sellerMayOperate,
} from "./policy";
import { checkMarketplaceRateLimit } from "./rate-limit";
import { adminLegalDecision, runRightsScan } from "./rights-scanner";
import { parseXlsxBuffer } from "./xlsx-import";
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
  OwnerOnboardingMeta,
  ProductListing,
  PurchaseIntent,
  QualityReport,
  RightsAttestation,
  RightsReport,
  VerificationStatus,
} from "./types";
import { EXAMPLE_REVENUE_SHARE } from "./types";
import type { CsvParseResult } from "./csv-import";

/** Webhook / test-checkout event ids already fulfilled (process-local idempotency). */
const fulfilledCheckoutEvents = new Set<string>();

export function resetMarketplaceCheckoutIdempotencyForTests(): void {
  fulfilledCheckoutEvents.clear();
}

/** N0RO commission example (15%). Not a final commercial rate — see EXAMPLE_REVENUE_SHARE. */
export const DEFAULT_COMMISSION_BPS = EXAMPLE_REVENUE_SHARE.noroBps;

function nid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

export type MarketplaceDeps = {
  repo?: MarketplaceRepository;
};

function repoOf(deps?: MarketplaceDeps): MarketplaceRepository {
  return deps?.repo ?? getMarketplaceRepository();
}

async function assertApprovedSeller(accountId: string, deps?: MarketplaceDeps): Promise<MarketplaceProfile> {
  const profile = await repoOf(deps).getProfileByAccount(accountId);
  const gate = sellerMayOperate(profile);
  if (!gate.ok) {
    throw Object.assign(new Error(gate.code), { code: gate.code, message: gate.message });
  }
  return profile!;
}

async function sellerStorageBytes(accountId: string, deps?: MarketplaceDeps): Promise<number> {
  const repo = repoOf(deps);
  const datasets = await repo.listDatasetsByOwner(accountId);
  let bytes = 0;
  for (const d of datasets) {
    if (d.status === "DELETED") continue;
    for (const imp of await repo.listImportsForDataset(d.id)) {
      bytes += imp.byteSize || 0;
    }
    for (const ev of await repo.listEvidence(d.id)) {
      bytes += ev.byteSize || 0;
    }
  }
  return bytes;
}

async function revokeEntitlementsForDataset(
  datasetId: string,
  actorAccountId: string,
  reason: string,
  deps?: MarketplaceDeps,
): Promise<number> {
  const repo = repoOf(deps);
  const purchases = await repo.listPurchasesForDataset(datasetId);
  let revoked = 0;
  for (const p of purchases) {
    if (p.status !== "COMPLETED" && p.status !== "PENDING_PAYMENT") continue;
    await repo.updatePurchaseIntent(p.id, { status: p.status === "COMPLETED" ? "REVOKED" : "CANCELLED" });
    revoked += 1;
  }
  if (revoked) {
    await repo.appendAudit({
      datasetId,
      actorAccountId,
      action: "entitlements_revoked",
      reason: reason.slice(0, 400),
      fromStatus: null,
      toStatus: null,
    });
  }
  return revoked;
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
  // Never allow self-service elevation to VERIFIED via profile PUT.
  // Allowlisted account ids are treated as pre-invited sellers.
  let verificationStatus: VerificationStatus = "UNVERIFIED";
  if (existing?.verificationStatus === "REJECTED") {
    verificationStatus = "REJECTED";
  } else if (existing?.verificationStatus === "VERIFIED") {
    verificationStatus = "VERIFIED";
  } else if (input.role === "seller" && isSellerAllowlisted(accountId)) {
    verificationStatus = "VERIFIED";
  } else if (existing?.verificationStatus === "PENDING") {
    verificationStatus = "PENDING";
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
    verificationStatus,
  });
}

export async function createDatasetDraft(
  accountId: string,
  input: {
    title: string;
    description: string;
    proposedPriceCents?: number | null;
    onboarding?: Partial<OwnerOnboardingMeta>;
  },
  deps?: MarketplaceDeps,
): Promise<MarketplaceDataset> {
  const repo = repoOf(deps);
  const profile = await assertApprovedSeller(accountId, deps);
  if (!input.title.trim()) {
    throw Object.assign(new Error("title_required"), { code: "invalid_dataset" });
  }
  const owned = (await repo.listDatasetsByOwner(accountId)).filter((d) => d.status !== "DELETED");
  assertSellerQuota({
    datasetCount: owned.length,
    storageBytes: await sellerStorageBytes(accountId, deps),
  });
  const represents = (input.onboarding?.represents || input.description || "").trim();
  const origin = (input.onboarding?.origin || "").trim();
  const licenceName = (input.onboarding?.licenceName || "").trim();
  const hasRights = Boolean(input.onboarding?.hasShareSellRights);
  const description = [
    represents || input.description.trim(),
    origin ? `Origin: ${origin}` : "",
    licenceName ? `Licence: ${licenceName}` : "",
    hasRights ? "Seller declares share/sell rights (pending formal attestation)." : "Share/sell rights not yet declared.",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);

  const rightsSeed: RightsAttestation | null =
    origin || licenceName
      ? {
          sourceName: origin || "Undeclared source",
          ownershipAuthority: profile.organization || "Seller organization",
          collectionMethod: "Owner upload (CSV/JSON)",
          licenceName: licenceName || "Pending",
          licenceUrl: null,
          dateCollected: new Date().toISOString().slice(0, 10),
          updateFrequency: "As provided by owner",
          intendedResaleRights: hasRights
            ? "Owner claims rights to share and sell after N0RO quality + rights approval"
            : "Rights not claimed yet",
          redistributionPermitted: hasRights ? true : null,
          commercialUsePermitted: hasRights ? true : null,
          attributionRequired: true,
          derivativeWorksPermitted: null,
          sublicensingPermitted: false,
          containsPersonalData: null,
          sellerAttestationAccepted: false,
          notes: input.onboarding?.apiConnectionRequested
            ? "API connection requested (not enabled yet)."
            : "Created via owner onboarding form.",
        }
      : null;

  const dataset = await repo.createDataset({
    id: nid("mds"),
    ownerAccountId: accountId,
    title: input.title.trim().slice(0, 160),
    description,
    status: "UPLOADED",
    qualityStatus: "PENDING",
    legalStatus: "PENDING",
    qualityWarnAccepted: false,
    qualityWarnAcceptedAt: null,
    qualityWarnAcceptedBy: null,
    qualityWarnAcceptedReason: null,
    statusReason:
      "Draft created. Upload CSV/JSON/Excel (.xlsx) or connect an API source. Private storage + 6-agent pipeline start on import.",
    proposedPriceCents: input.proposedPriceCents ?? null,
    currency: "USD",
    commissionBps: DEFAULT_COMMISSION_BPS,
    schemaJson: "[]",
    coverageSummary: "",
    limitations: "",
    attributionNotice: origin ? `Source: ${origin}` : "",
    independentlyVerifiedFields: false,
    rights: rightsSeed,
    rowCount: null,
  });
  await repo.appendAudit({
    datasetId: dataset.id,
    actorAccountId: accountId,
    action: "dataset_created",
    reason: "Seller created draft dataset with onboarding metadata",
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
  // Ownership before approval so cross-account probes get forbidden, not profile_required.
  await assertDatasetOwner(accountId, datasetId, deps);
  await assertApprovedSeller(accountId, deps);

  const rate = checkMarketplaceRateLimit({
    key: `import:${accountId}`,
    limit: MARKETPLACE_IMPORT_RATE_LIMIT,
    windowMs: MARKETPLACE_IMPORT_RATE_WINDOW_MS,
  });
  if (!rate.ok) {
    throw Object.assign(new Error("rate_limited"), {
      code: "rate_limited",
      message: "Too many imports. Try again later.",
      retryAfterMs: rate.retryAfterMs,
    });
  }

  assertSellerQuota({
    datasetCount: 0,
    storageBytes: (await sellerStorageBytes(accountId, deps)) + file.buffer.length,
  });

  const current = await repo.getDataset(datasetId);
  if (current && (current.status === "DELETED" || current.status === "WITHDRAWN")) {
    throw Object.assign(new Error("dataset_not_mutable"), { code: "dataset_not_mutable" });
  }

  const meta = validateUploadMeta({
    filename: file.filename,
    mimeType: file.mimeType,
    byteSize: file.buffer.length,
    maxBytes: MARKETPLACE_MAX_UPLOAD_BYTES,
    allowed: ["csv", "json", "xlsx"],
  });
  if (!meta.ok) throw Object.assign(new Error(meta.message), { code: meta.code });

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
    let parsed: CsvParseResult;
    try {
      parsed =
        meta.kind === "json"
          ? parseJsonRecords(file.buffer)
          : meta.kind === "xlsx"
            ? await parseXlsxBuffer(file.buffer)
            : await parseCsvStream(Readable.from(file.buffer));
    } catch (parseErr) {
      const msg = String((parseErr as Error)?.message || parseErr);
      // Truncated/corrupt OOXML often still matches the ZIP magic used in signatureLooksValid.
      if (meta.kind === "xlsx") {
        throw Object.assign(new Error(msg || "Invalid or corrupted Excel file."), {
          code: "unsupported_format",
        });
      }
      throw parseErr;
    }

    const datasetBefore = await repo.getDataset(datasetId);
    const priorPipeline = await repo.getPipelineReport(datasetId);
    const version = (priorPipeline?.version ?? 0) + 1;
    const enrichmentAllowed = Boolean(
      datasetBefore?.rights?.redistributionPermitted ||
        datasetBefore?.rights?.commercialUsePermitted,
    );

    const { pipeline, quality, processed } = runMarketplaceAgentPipeline({
      datasetId,
      version,
      parsed,
      enrichmentAllowed,
      proposedPriceCents: datasetBefore?.proposedPriceCents ?? null,
      licenceName: datasetBefore?.rights?.licenceName || "Pending seller licence",
    });

    const processedKey = newStorageKey("processed", `v${version}.csv`);
    const csv = rowsToCsv(processed.headers, processed.rows);
    await writeUploadBuffer(
      accountId,
      datasetId,
      processedKey,
      Buffer.from(csv, "utf8"),
      MARKETPLACE_MAX_UPLOAD_BYTES,
    );
    pipeline.processedStorageKey = processedKey;

    await repo.updateImport(imp.id, {
      status: "SUCCEEDED",
      estimatedRows: parsed.rowCount,
      processedRows: processed.rowCount,
      fieldMappingJson: JSON.stringify(
        Object.fromEntries(parsed.headers.map((h) => [h, h])),
      ),
    });

    await repo.saveQualityReport(quality);
    await repo.savePipelineReport(pipeline);
    await repo.saveProductListing(pipeline.product);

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

    const statusReason = [
      statusReasonFor(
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
      ),
      `Pipeline v${version}: ${pipeline.originalRowCount} → ${pipeline.processedRowCount} rows` +
        ` (−${pipeline.duplicatesRemoved} dupes, +${pipeline.enrichmentAdded} enrichments).` +
        ` Owner must accept quality report or send back to processing.`,
    ].join(" ");

    const updated = await repo.updateDataset(datasetId, {
      status: next,
      qualityStatus: quality.status,
      legalStatus: rightsReport.status,
      qualityWarnAccepted: false,
      qualityWarnAcceptedAt: null,
      qualityWarnAcceptedBy: null,
      qualityWarnAcceptedReason: null,
      statusReason,
      rowCount: processed.rowCount,
      schemaJson: JSON.stringify(pipeline.fieldDefinitions),
      coverageSummary: `${pipeline.processedRowCount} clean rows (from ${pipeline.originalRowCount}) · ${quality.columnCount} columns · v${version}`,
      limitations: quality.notes.join(" "),
      commissionBps: DEFAULT_COMMISSION_BPS,
    });

    await repo.appendAudit({
      datasetId,
      actorAccountId: accountId,
      action: "import_scanned",
      reason: `Import + 6-agent pipeline v${version}; quality=${quality.status}; legal=${rightsReport.status}`,
      fromStatus: "SCANNING",
      toStatus: next,
    });

    return {
      import: await repo.getImport(imp.id),
      dataset: updated,
      quality,
      pipeline,
      product: pipeline.product,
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
      statusReason: `Import failed: ${safe.slice(0, 200)}. You may retry with a valid CSV, JSON, or Excel (.xlsx) file.`,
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

/** Owner API connection: pull a public HTTPS JSON/CSV feed into the same import + pipeline path. */
export async function importDatasetFromApiSource(
  accountId: string,
  datasetId: string,
  input: { url: string; bearerToken?: string | null; format?: "json" | "csv" | "auto" },
  deps?: MarketplaceDeps,
) {
  await assertDatasetOwner(accountId, datasetId, deps);
  await assertApprovedSeller(accountId, deps);
  const fetched = await fetchMarketplaceApiSource(input);
  const result = await importDatasetFile(
    accountId,
    datasetId,
    {
      filename: fetched.filename,
      mimeType: fetched.mimeType,
      buffer: fetched.buffer,
    },
    deps,
  );
  const repo = repoOf(deps);
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "api_source_imported",
    reason: `Imported from API source host (rows=${fetched.parsed.rowCount})`,
    fromStatus: result.dataset?.status ?? null,
    toStatus: result.dataset?.status ?? null,
  });
  return { ...result, apiSource: { urlHost: safeHost(input.url), rowCount: fetched.parsed.rowCount, byteSize: fetched.byteSize } };
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "unknown";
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

  // Sellers (and anyone acting as the dataset owner) cannot approve/publish their own listing.
  if (
    dataset.ownerAccountId === adminAccountId &&
    (action === "approve" ||
      action === "publish" ||
      action === "accept_quality_warn" ||
      action === "reject" ||
      action === "request_evidence")
  ) {
    throw Object.assign(new Error("self_review_forbidden"), {
      code: "self_review_forbidden",
      message: "You cannot moderate a dataset you own.",
    });
  }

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
    // Idempotent: already published with gates intact → no-op success.
    if (
      dataset.status === "PUBLISHED" &&
      legalStatus === "APPROVED" &&
      qualityGateSatisfied(qualityStatus, qualityWarnAccepted)
    ) {
      await repo.appendAudit({
        datasetId,
        actorAccountId: adminAccountId,
        action: "publish_idempotent",
        reason: auditedReason,
        fromStatus: "PUBLISHED",
        toStatus: "PUBLISHED",
      });
      return {
        dataset,
        rights,
        quality,
        gate: explainDatasetState({
          status: "PUBLISHED",
          qualityStatus,
          legalStatus,
          qualityWarnAccepted,
          rightsUnresolved: rights?.unresolvedQuestions,
          qualityNotes: quality?.notes,
        }),
      };
    }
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

/** Owner accepts the quality report (step 4) — does not approve legal sellability. */
export async function ownerAcceptQualityReport(
  accountId: string,
  datasetId: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  const pipeline = await repo.getPipelineReport(datasetId);
  if (!pipeline) {
    throw Object.assign(new Error("pipeline_required"), { code: "pipeline_required" });
  }
  const product = {
    ...pipeline.product,
    ...(await repo.getProductListing(datasetId)),
    ownerAcceptedQuality: true,
  };
  const nextPipeline = { ...pipeline, ownerDecision: "ACCEPTED" as const, product };
  await repo.savePipelineReport(nextPipeline);
  await repo.saveProductListing(product);
  const dataset = await repo.getDataset(datasetId);
  const updated = await repo.updateDataset(datasetId, {
    statusReason: [
      dataset?.statusReason?.split(" Owner must")[0] || dataset?.statusReason || "",
      "Owner accepted quality report. Submit rights attestation; N0RO publishes only after quality + rights approval.",
    ]
      .filter(Boolean)
      .join(" "),
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "owner_accepted_quality",
    reason: `Owner accepted pipeline v${pipeline.version} (${pipeline.processedRowCount} rows)`,
    fromStatus: dataset?.status ?? null,
    toStatus: dataset?.status ?? null,
  });
  return { dataset: updated, pipeline: nextPipeline, product };
}

/** Owner rejects quality and requests reprocessing (re-import / re-run). */
export async function ownerRejectQualityReport(
  accountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  const pipeline = await repo.getPipelineReport(datasetId);
  if (!pipeline) {
    throw Object.assign(new Error("pipeline_required"), { code: "pipeline_required" });
  }
  const audited = requireAdminReason(reason);
  const nextPipeline = {
    ...pipeline,
    ownerDecision: "REJECTED_REPROCESS" as const,
    product: { ...pipeline.product, ownerAcceptedQuality: false },
  };
  await repo.savePipelineReport(nextPipeline);
  await repo.saveProductListing(nextPipeline.product);
  const dataset = await repo.getDataset(datasetId);
  const updated = await repo.updateDataset(datasetId, {
    status: "UPLOADED",
    qualityStatus: "PENDING",
    qualityWarnAccepted: false,
    qualityWarnAcceptedAt: null,
    qualityWarnAcceptedBy: null,
    qualityWarnAcceptedReason: null,
    statusReason: `Owner sent dataset back to processing: ${audited.slice(0, 200)}. Re-upload or re-import to run the 6-agent pipeline again. Original bytes preserved.`,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "owner_rejected_quality_reprocess",
    reason: audited,
    fromStatus: dataset?.status ?? null,
    toStatus: "UPLOADED",
  });
  return { dataset: updated, pipeline: nextPipeline };
}

/** Owner sets commercial product knobs before publish (price, licence, delivery, one-time vs sub). */
export async function updateDatasetProductListing(
  accountId: string,
  datasetId: string,
  input: Partial<
    Pick<ProductListing, "priceCents" | "pricingModel" | "deliveryModes" | "licenceName" | "buyerPermissions">
  >,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertDatasetOwner(accountId, datasetId, deps);
  const existing =
    (await repo.getProductListing(datasetId)) ||
    (await repo.getPipelineReport(datasetId))?.product ||
    null;
  if (!existing) {
    throw Object.assign(new Error("pipeline_required"), {
      code: "pipeline_required",
      message: "Run import/pipeline before configuring the product listing.",
    });
  }
  const modes = input.deliveryModes?.length
    ? input.deliveryModes.filter((m) =>
        m === "csv_download" || m === "json_download" || m === "api",
      )
    : existing.deliveryModes;
  const listing: ProductListing = {
    ...existing,
    priceCents:
      input.priceCents === undefined
        ? existing.priceCents
        : input.priceCents == null
          ? null
          : Math.max(0, Math.floor(Number(input.priceCents))),
    pricingModel:
      input.pricingModel === "subscription" || input.pricingModel === "one_time"
        ? input.pricingModel
        : existing.pricingModel,
    deliveryModes: modes.length ? modes : existing.deliveryModes,
    licenceName: input.licenceName?.trim()
      ? input.licenceName.trim().slice(0, 160)
      : existing.licenceName,
    buyerPermissions: input.buyerPermissions?.trim()
      ? input.buyerPermissions.trim().slice(0, 500)
      : existing.buyerPermissions,
    commissionBps: DEFAULT_COMMISSION_BPS,
    ownerShareBps: EXAMPLE_REVENUE_SHARE.ownerBps,
  };
  await repo.saveProductListing(listing);
  const pipeline = await repo.getPipelineReport(datasetId);
  if (pipeline) {
    await repo.savePipelineReport({ ...pipeline, product: listing });
  }

  const before = await repo.getDataset(datasetId);
  const materialChange =
    before?.status === "PUBLISHED" &&
    (listing.licenceName !== existing.licenceName ||
      listing.pricingModel !== existing.pricingModel ||
      (listing.priceCents ?? 0) !== (existing.priceCents ?? 0));

  const updated = await repo.updateDataset(datasetId, {
    proposedPriceCents: listing.priceCents,
    commissionBps: listing.commissionBps,
    attributionNotice: `Licence: ${listing.licenceName}`,
    ...(materialChange
      ? {
          status: "REVIEW_REQUIRED" as const,
          statusReason:
            "Material product/pricing/licence change after publish — withdrawn from catalog pending admin re-review.",
          publishedAt: null,
        }
      : {}),
  });
  if (materialChange) {
    await revokeEntitlementsForDataset(
      datasetId,
      accountId,
      "Material listing change after publish — entitlements revoked pending re-review",
      deps,
    );
  }
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: materialChange ? "product_listing_updated_rereview" : "product_listing_updated",
    reason: `${listing.pricingModel}; ${listing.deliveryModes.join("+")}; ${listing.licenceName}`,
    fromStatus: before?.status ?? null,
    toStatus: updated?.status ?? null,
  });
  return { dataset: updated, product: listing, requiresRereview: materialChange };
}

/** Revenue-share guidance for API usage — only pay sellers when usage ties to their dataset. */
export function marketplaceRevenueSharePolicy() {
  return {
    exampleSaleUsd: 100,
    ownerUsd: 85,
    noroUsd: 15,
    ...EXAMPLE_REVENUE_SHARE,
    apiSubscriptionRule:
      "API subscription revenue share is calculated only when metered usage is attributable to a seller dataset (dataset id on each request). Unattributable usage is not paid to sellers.",
    marginNote:
      "Storage, AI processing, support, payment fees, refunds, and enrichment may reduce N0RO margin below the example commission.",
  };
}

export async function attemptPurchase(
  buyerAccountId: string,
  datasetId: string,
  termsAccepted: boolean,
  deps?: MarketplaceDeps,
): Promise<
  PurchaseIntent & {
    revenueShare: ReturnType<typeof marketplaceRevenueSharePolicy>;
    mode: string;
    checkoutUrl?: string | null;
    checkoutSessionId?: string | null;
    checkoutBlocker?: string | null;
  }
> {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset || dataset.status !== "PUBLISHED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }
  if (!termsAccepted) {
    throw Object.assign(new Error("terms_required"), { code: "terms_required" });
  }

  const existing = await repo.getCompletedPurchase(buyerAccountId, datasetId);
  if (existing) {
    return {
      ...existing,
      revenueShare: marketplaceRevenueSharePolicy(),
      mode: marketplacePurchaseMode(),
    };
  }

  const mode = marketplacePurchaseMode();
  const product = await repo.getProductListing(datasetId);
  const amountCents = product?.priceCents ?? dataset.proposedPriceCents;

  if (mode === "disabled" || !marketplacePurchasesEnabled()) {
    const intent = await repo.createPurchaseIntent({
      datasetId,
      buyerAccountId,
      status: "DISABLED",
      termsAcceptedAt: new Date().toISOString(),
      amountCents,
      externalRef: null,
    });
    await repo.appendAudit({
      datasetId,
      actorAccountId: buyerAccountId,
      action: "purchase_attempt_disabled",
      reason: "Marketplace purchases disabled via NORO_MARKETPLACE_PURCHASES_ENABLED",
      fromStatus: dataset.status,
      toStatus: dataset.status,
    });
    throw Object.assign(new Error("purchase_disabled"), {
      code: "purchase_disabled",
      message: "Marketplace purchases are disabled.",
      intent,
    });
  }

  if (mode === "stripe_test") {
    if (amountCents == null || !Number.isFinite(amountCents) || amountCents < 50) {
      throw Object.assign(new Error("price_required"), {
        code: "price_required",
        message: "Published listing needs a price of at least 50 cents for Stripe test checkout.",
      });
    }
    const externalRef = nid("mchk");
    const intent = await repo.createPurchaseIntent({
      datasetId,
      buyerAccountId,
      status: "PENDING_PAYMENT",
      termsAcceptedAt: new Date().toISOString(),
      amountCents,
      externalRef,
    });

    const keyStatus = marketplaceStripeSecretKey();
    let checkoutUrl: string | null = null;
    let checkoutSessionId: string | null = null;
    let checkoutBlocker: string | null = null;

    if (!keyStatus.configured) {
      checkoutBlocker = keyStatus.reason;
      await repo.appendAudit({
        datasetId,
        actorAccountId: buyerAccountId,
        action: "purchase_pending",
        reason: `Pending test checkout (no session); amountCents=${amountCents}; ref=${intent.externalRef}; blocker=${checkoutBlocker}`,
        fromStatus: dataset.status,
        toStatus: dataset.status,
      });
    } else {
      try {
        const session = await createMarketplaceCheckoutSession({
          purchaseId: intent.id,
          buyerAccountId,
          datasetId,
          datasetTitle: dataset.title,
          amountCents,
          externalRef: intent.externalRef || externalRef,
        });
        checkoutUrl = session.checkoutUrl;
        checkoutSessionId = session.sessionId;
        await repo.appendAudit({
          datasetId,
          actorAccountId: buyerAccountId,
          action: "purchase_pending",
          reason: `Pending Stripe test checkout; amountCents=${amountCents}; ref=${intent.externalRef}; session=${checkoutSessionId}`,
          fromStatus: dataset.status,
          toStatus: dataset.status,
        });
      } catch (e) {
        checkoutBlocker = (e as { code?: string }).code || "checkout_session_failed";
        await repo.appendAudit({
          datasetId,
          actorAccountId: buyerAccountId,
          action: "purchase_pending",
          reason: `Pending test checkout (session failed); amountCents=${amountCents}; ref=${intent.externalRef}; blocker=${checkoutBlocker}`,
          fromStatus: dataset.status,
          toStatus: dataset.status,
        });
      }
    }

    return {
      ...intent,
      revenueShare: marketplaceRevenueSharePolicy(),
      mode: "stripe_test" as const,
      checkoutUrl,
      checkoutSessionId,
      checkoutBlocker,
    };
  }

  // ledger mode — grants entitlement without card capture (test / controlled environments only)
  const intent = await repo.createPurchaseIntent({
    datasetId,
    buyerAccountId,
    status: "COMPLETED",
    termsAcceptedAt: new Date().toISOString(),
    amountCents,
    externalRef: null,
  });
  const share = marketplaceRevenueSharePolicy();
  const ownerCut =
    amountCents == null ? null : Math.floor((amountCents * share.ownerBps) / 10_000);
  const noroCut =
    amountCents == null ? null : Math.floor((amountCents * share.noroBps) / 10_000);
  await repo.appendAudit({
    datasetId,
    actorAccountId: buyerAccountId,
    action: "purchase_completed",
    reason: `Ledger purchase completed; amountCents=${amountCents ?? "n/a"}; owner=${ownerCut ?? "n/a"}; noro=${noroCut ?? "n/a"}; mode=ledger`,
    fromStatus: dataset.status,
    toStatus: dataset.status,
  });
  return { ...intent, revenueShare: share, mode: "ledger" };
}

/**
 * Complete a PENDING_PAYMENT intent after verified webhook / test checkout.
 * Idempotent on eventId. Rejects price tampering (amount must match listing).
 */
export async function fulfillMarketplacePurchase(input: {
  purchaseId: string;
  buyerAccountId: string;
  eventId: string;
  amountCents?: number | null;
  outcome: "completed" | "cancelled" | "refunded";
  deps?: MarketplaceDeps;
}): Promise<PurchaseIntent> {
  const repo = repoOf(input.deps);
  if (fulfilledCheckoutEvents.has(input.eventId)) {
    const existing = await repo.getPurchaseIntent(input.purchaseId);
    if (existing) return existing;
  }

  const intent = await repo.getPurchaseIntent(input.purchaseId);
  if (!intent) throw Object.assign(new Error("not_found"), { code: "not_found" });
  if (intent.buyerAccountId !== input.buyerAccountId) {
    throw Object.assign(new Error("forbidden"), { code: "forbidden" });
  }

  const dataset = await repo.getDataset(intent.datasetId);
  if (!dataset) {
    throw Object.assign(new Error("not_found"), { code: "not_found" });
  }

  if (input.outcome === "cancelled") {
    const updated =
      (await repo.updatePurchaseIntent(intent.id, { status: "CANCELLED" })) ?? intent;
    fulfilledCheckoutEvents.add(input.eventId);
    await repo.appendAudit({
      datasetId: intent.datasetId,
      actorAccountId: input.buyerAccountId,
      action: "purchase_cancelled",
      reason: `event=${input.eventId}`,
      fromStatus: intent.status,
      toStatus: "CANCELLED",
    });
    return updated;
  }

  if (input.outcome === "refunded") {
    // Refunds/disputes apply even if listing was later withdrawn/suspended.
    const updated =
      (await repo.updatePurchaseIntent(intent.id, { status: "REFUNDED" })) ?? intent;
    fulfilledCheckoutEvents.add(input.eventId);
    await repo.appendAudit({
      datasetId: intent.datasetId,
      actorAccountId: input.buyerAccountId,
      action: "purchase_refunded",
      reason: `event=${input.eventId}`,
      fromStatus: intent.status,
      toStatus: "REFUNDED",
    });
    return updated;
  }

  if (dataset.status !== "PUBLISHED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }

  if (intent.status === "COMPLETED") {
    fulfilledCheckoutEvents.add(input.eventId);
    return intent;
  }
  if (intent.status !== "PENDING_PAYMENT") {
    throw Object.assign(new Error("invalid_purchase_state"), { code: "invalid_purchase_state" });
  }

  const product = await repo.getProductListing(intent.datasetId);
  const expected = product?.priceCents ?? dataset.proposedPriceCents;
  if (
    input.amountCents != null &&
    expected != null &&
    Number(input.amountCents) !== Number(expected)
  ) {
    throw Object.assign(new Error("price_tamper"), {
      code: "price_tamper",
      message: "Paid amount does not match listing price.",
    });
  }

  const updated = await repo.updatePurchaseIntent(intent.id, { status: "COMPLETED" });
  fulfilledCheckoutEvents.add(input.eventId);
  await repo.appendAudit({
    datasetId: intent.datasetId,
    actorAccountId: input.buyerAccountId,
    action: "purchase_completed",
    reason: `Checkout fulfilled; event=${input.eventId}; amountCents=${expected ?? "n/a"}`,
    fromStatus: intent.status,
    toStatus: "COMPLETED",
  });
  return updated ?? intent;
}

/** Non-production helper: complete stripe_test PENDING intents without Stripe credentials. */
export async function completeMarketplaceTestCheckout(
  buyerAccountId: string,
  purchaseId: string,
  deps?: MarketplaceDeps,
): Promise<PurchaseIntent> {
  if (!marketplaceTestCheckoutAllowed()) {
    throw Object.assign(new Error("test_checkout_forbidden"), {
      code: "test_checkout_forbidden",
      message: "Test checkout completion is not allowed in this environment.",
    });
  }
  return fulfillMarketplacePurchase({
    purchaseId,
    buyerAccountId,
    eventId: `test_complete:${purchaseId}`,
    outcome: "completed",
    deps,
  });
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
 * Revokes buyer entitlements so stale downloads cannot continue.
 */
export async function takedownDataset(
  adminAccountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const result = await adminReviewDataset(adminAccountId, datasetId, "suspend", reason, deps);
  await revokeEntitlementsForDataset(datasetId, adminAccountId, `Takedown: ${reason}`, deps);
  return result;
}

/** Buyer download/API access — requires COMPLETED purchase (or dataset owner). */
export async function authorizeBuyerDatasetAccess(
  buyerAccountId: string,
  datasetId: string,
  deps?: MarketplaceDeps,
): Promise<{ dataset: MarketplaceDataset; purchase: PurchaseIntent | null; asOwner: boolean }> {
  const repo = repoOf(deps);
  const dataset = await repo.getDataset(datasetId);
  if (!dataset || dataset.status === "DELETED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }
  if (dataset.ownerAccountId === buyerAccountId) {
    return { dataset, purchase: null, asOwner: true };
  }
  // Takedown / withdraw policy: suspended & withdrawn listings are not downloadable
  // even with a prior COMPLETED entitlement (explicit revocation policy).
  if (dataset.status === "SUSPENDED" || dataset.status === "WITHDRAWN") {
    throw Object.assign(new Error("dataset_unavailable"), {
      code: "dataset_unavailable",
      message: "This dataset has been taken down or withdrawn and is no longer available for download.",
    });
  }
  if (dataset.status !== "PUBLISHED") {
    throw Object.assign(new Error("not_for_sale"), { code: "not_for_sale" });
  }
  const purchase = await repo.getCompletedPurchase(buyerAccountId, datasetId);
  if (!purchase) {
    throw Object.assign(new Error("download_requires_completed_purchase"), {
      code: "purchase_required",
      message: "Dataset access requires a completed purchase.",
    });
  }
  return { dataset, purchase, asOwner: false };
}

export async function downloadPurchasedDataset(
  buyerAccountId: string,
  datasetId: string,
  format: "csv" | "json" = "csv",
  deps?: MarketplaceDeps,
) {
  const { dataset } = await authorizeBuyerDatasetAccess(buyerAccountId, datasetId, deps);
  const product = await repoOf(deps).getProductListing(datasetId);
  const needed = format === "json" ? "json_download" : "csv_download";
  if (
    product?.deliveryModes?.length &&
    dataset.ownerAccountId !== buyerAccountId &&
    !product.deliveryModes.includes(needed)
  ) {
    throw Object.assign(new Error("delivery_mode_not_licensed"), { code: "delivery_mode_not_licensed" });
  }

  const pipeline = await repoOf(deps).getPipelineReport(datasetId);
  let body: string;
  let filename: string;
  if (pipeline?.processedStorageKey) {
    const buf = await readUploadBuffer(dataset.ownerAccountId, datasetId, pipeline.processedStorageKey);
    body = buf.toString("utf8");
    if (format === "json") {
      const parsed = await parseCsvStream(Readable.from(Buffer.from(body, "utf8")));
      body = JSON.stringify(parsed.rows, null, 2);
      filename = `${dataset.id}_processed.json`;
    } else {
      filename = `${dataset.id}_processed.csv`;
    }
  } else {
    throw Object.assign(new Error("processed_version_missing"), { code: "processed_version_missing" });
  }

  await repoOf(deps).appendAudit({
    datasetId,
    actorAccountId: buyerAccountId,
    action: "dataset_downloaded",
    reason: `format=${format}`,
    fromStatus: dataset.status,
    toStatus: dataset.status,
  });

  return {
    datasetId,
    filename,
    contentType: format === "json" ? "application/json" : "text/csv",
    body,
    rowCount: pipeline.processedRowCount,
    version: pipeline.version,
  };
}

/** Attributable Data API: search/filter records for entitled buyers (dataset id required). */
export async function searchPurchasedRecords(
  buyerAccountId: string,
  datasetId: string,
  query: { q?: string; field?: string; equals?: string; contains?: string; limit?: number; offset?: number },
  deps?: MarketplaceDeps,
) {
  const { dataset } = await authorizeBuyerDatasetAccess(buyerAccountId, datasetId, deps);
  const product = await repoOf(deps).getProductListing(datasetId);
  if (
    product?.deliveryModes?.length &&
    !product.deliveryModes.includes("api") &&
    dataset.ownerAccountId !== buyerAccountId
  ) {
    throw Object.assign(new Error("api_not_licensed"), { code: "api_not_licensed" });
  }
  const pipeline = await repoOf(deps).getPipelineReport(datasetId);
  if (!pipeline?.processedStorageKey) {
    throw Object.assign(new Error("processed_version_missing"), { code: "processed_version_missing" });
  }
  const buf = await readUploadBuffer(dataset.ownerAccountId, datasetId, pipeline.processedStorageKey);
  const parsed = await parseCsvStream(Readable.from(buf));
  let rows = parsed.rows;
  const q = (query.q || "").trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(q)));
  }
  if (query.field && query.equals != null) {
    const field = query.field;
    rows = rows.filter((r) => String(r[field] ?? "") === query.equals);
  }
  if (query.field && query.contains != null) {
    const field = query.field;
    const needle = query.contains.toLowerCase();
    rows = rows.filter((r) => String(r[field] ?? "").toLowerCase().includes(needle));
  }
  const offset = Math.max(0, Math.floor(query.offset ?? 0));
  const limit = Math.min(100, Math.max(1, Math.floor(query.limit ?? 25)));
  const slice = rows.slice(offset, offset + limit);

  await repoOf(deps).appendAudit({
    datasetId,
    actorAccountId: buyerAccountId,
    action: "dataset_api_query",
    reason: `attributable_usage; returned=${slice.length}; offset=${offset}; q=${q ? "yes" : "no"}`,
    fromStatus: dataset.status,
    toStatus: dataset.status,
  });

  return {
    datasetId,
    version: pipeline.version,
    totalMatched: rows.length,
    offset,
    limit,
    records: slice,
    attribution: {
      datasetId,
      licenceName: product?.licenceName ?? dataset.rights?.licenceName ?? null,
      revenueShareRule: marketplaceRevenueSharePolicy().apiSubscriptionRule,
    },
  };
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

export async function openPrivateUploadStreamForOwner(
  accountId: string,
  datasetId: string,
  storageKey: string,
  deps?: MarketplaceDeps,
) {
  await authorizePrivateDownload(accountId, datasetId, storageKey, deps);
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

/**
 * Seller withdraws a published listing (or requests takedown). Removes from catalog,
 * revokes entitlements, keeps private files until deletion.
 */
export async function sellerWithdrawDataset(
  accountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await assertDatasetOwner(accountId, datasetId, deps);
  const audited = requireAdminReason(reason);
  if (dataset.status === "DELETED") {
    throw Object.assign(new Error("already_deleted"), { code: "already_deleted" });
  }
  const updated = await repo.updateDataset(datasetId, {
    status: "WITHDRAWN",
    publishedAt: null,
    statusReason: `Seller withdrew listing: ${audited.slice(0, 200)}`,
  });
  await revokeEntitlementsForDataset(datasetId, accountId, `Seller withdraw: ${audited}`, deps);
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "seller_withdraw",
    reason: audited,
    fromStatus: dataset.status,
    toStatus: "WITHDRAWN",
  });
  return { dataset: updated };
}

/**
 * Seller deletes a non-published dataset (or a withdrawn one): cleans private files,
 * marks DELETED, auditable. Published datasets must be withdrawn first.
 */
export async function sellerDeleteDataset(
  accountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  const dataset = await assertDatasetOwner(accountId, datasetId, deps);
  const audited = requireAdminReason(reason);
  if (dataset.status === "PUBLISHED") {
    throw Object.assign(new Error("withdraw_required"), {
      code: "withdraw_required",
      message: "Withdraw the published listing before deleting private files.",
    });
  }
  if (dataset.status === "DELETED") {
    throw Object.assign(new Error("already_deleted"), { code: "already_deleted" });
  }
  await cleanupDatasetFiles(accountId, datasetId);
  await revokeEntitlementsForDataset(datasetId, accountId, `Seller delete: ${audited}`, deps);
  const updated = await repo.updateDataset(datasetId, {
    status: "DELETED",
    publishedAt: null,
    statusReason: `Seller deleted dataset: ${audited.slice(0, 200)}`,
    rowCount: null,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "seller_delete",
    reason: audited,
    fromStatus: dataset.status,
    toStatus: "DELETED",
  });
  return { dataset: updated };
}

/** Seller sales report — ledger/test purchases only; payouts are not claimed. */
export async function sellerSalesReport(accountId: string, deps?: MarketplaceDeps) {
  await assertApprovedSeller(accountId, deps);
  const repo = repoOf(deps);
  const datasets = await repo.listDatasetsByOwner(accountId);
  const share = marketplaceRevenueSharePolicy();
  const rows: Array<{
    datasetId: string;
    title: string;
    purchaseId: string;
    status: string;
    settlementStatus: "pending" | "settled" | "refunded" | "cancelled" | "revoked";
    amountCents: number | null;
    platformFeeCents: number | null;
    netAmountCents: number | null;
    commissionBps: number;
    createdAt: string;
  }> = [];
  for (const d of datasets) {
    const bps = d.commissionBps || share.noroBps;
    for (const p of await repo.listPurchasesForDataset(d.id)) {
      const amount = p.amountCents;
      const split = amount == null ? null : calculateCommissionSplit(amount, bps);
      const settlementStatus =
        p.status === "COMPLETED"
          ? "settled"
          : p.status === "REFUNDED"
            ? "refunded"
            : p.status === "REVOKED"
              ? "revoked"
              : p.status === "CANCELLED" || p.status === "DISABLED"
                ? "cancelled"
                : "pending";
      rows.push({
        datasetId: d.id,
        title: d.title,
        purchaseId: p.id,
        status: p.status,
        settlementStatus,
        amountCents: amount,
        platformFeeCents: split?.platformFeeCents ?? null,
        netAmountCents: split?.netAmountCents ?? null,
        commissionBps: bps,
        createdAt: p.createdAt,
      });
    }
  }
  const ledger = reconcileSellerLedger(rows);
  const balance = computeSellerBalance(rows);
  return {
    sales: rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    ledger,
    balance,
    payoutStatus: "not_integrated" as const,
    payoutsEnabled: false as const,
    payoutNote:
      "Payouts are not yet available. Ledger/balance figures are for reconciliation only; no funds are transferred.",
    revenueShare: share,
  };
}

/** Sum COMPLETED gross − REFUNDED gross; fees follow the same rule. */
export function reconcileSellerLedger(
  rows: Array<{
    status: string;
    amountCents: number | null;
    platformFeeCents: number | null;
    netAmountCents: number | null;
  }>,
) {
  const balance = computeSellerBalance(rows);
  return {
    grossCents: balance.availableGrossCents,
    platformFeeCents: balance.platformFeeCents,
    netCents: balance.availableNetCents,
    refundedGrossCents: balance.refundedGrossCents,
    pendingGrossCents: balance.pendingGrossCents,
    balanced: balance.balanced,
  };
}

/**
 * After admin request_evidence / request_changes, seller acknowledges and returns
 * the same dataset id to UPLOADED for re-import (no duplicate listing).
 */
export async function sellerResubmitAfterChanges(
  accountId: string,
  datasetId: string,
  reason: string,
  deps?: MarketplaceDeps,
) {
  const repo = repoOf(deps);
  await assertApprovedSeller(accountId, deps);
  const dataset = await assertDatasetOwner(accountId, datasetId, deps);
  const audited = requireAdminReason(reason);
  if (dataset.status === "PUBLISHED" || dataset.status === "DELETED") {
    throw Object.assign(new Error("resubmit_not_allowed"), {
      code: "resubmit_not_allowed",
      message: "Published or deleted datasets cannot use the changes-resubmit path.",
    });
  }
  const updated = await repo.updateDataset(datasetId, {
    status: "UPLOADED",
    qualityStatus: "PENDING",
    qualityWarnAccepted: false,
    qualityWarnAcceptedAt: null,
    qualityWarnAcceptedBy: null,
    qualityWarnAcceptedReason: null,
    statusReason: `Seller resubmitting after requested changes: ${audited.slice(0, 200)}. Re-import to run processing again.`,
  });
  await repo.appendAudit({
    datasetId,
    actorAccountId: accountId,
    action: "seller_resubmit_after_changes",
    reason: audited,
    fromStatus: dataset.status,
    toStatus: "UPLOADED",
  });
  return { dataset: updated };
}

/** Issue a short-lived download grant after entitlement check. */
export async function createEntitledDownloadGrant(
  buyerAccountId: string,
  datasetId: string,
  format: "csv" | "json" = "csv",
  deps?: MarketplaceDeps,
) {
  await authorizeBuyerDatasetAccess(buyerAccountId, datasetId, deps);
  const { issueDownloadGrant } = await import("./download-grant");
  const grant = issueDownloadGrant({ buyerAccountId, datasetId, format, ttlSec: 300 });
  await repoOf(deps).appendAudit({
    datasetId,
    actorAccountId: buyerAccountId,
    action: "download_grant_issued",
    reason: `format=${format}; ttlSec=${grant.ttlSec}`,
    fromStatus: null,
    toStatus: null,
  });
  return grant;
}

/** Invite / approve / reject a seller (admin). Allowlisted accounts may also be marked VERIFIED. */
export async function inviteOrVerifySeller(
  adminAccountId: string,
  sellerAccountId: string,
  status: Extract<VerificationStatus, "VERIFIED" | "REJECTED" | "PENDING">,
  reason: string,
  deps?: MarketplaceDeps,
) {
  return setSellerVerification(adminAccountId, sellerAccountId, status, reason, deps);
}
