import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type {
  MarketplaceAuditEvent,
  MarketplaceDataset,
  MarketplaceImport,
  MarketplaceProfile,
  MarketplaceRepository,
  MarketplaceRole,
  PipelineReport,
  ProductListing,
  PurchaseIntent,
  QualityReport,
  QualityStatus,
  RightsAttestation,
  RightsReport,
  VerificationStatus,
  DatasetStatus,
  LegalStatus,
} from "./types";

function nid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

function mapProfile(row: {
  id: string;
  accountId: string;
  role: string;
  displayName: string;
  organization: string;
  country: string;
  businessContact: string;
  website: string | null;
  businessType: string;
  verificationStatus: string;
  createdAt: Date;
  updatedAt: Date;
}): MarketplaceProfile {
  return {
    id: row.id,
    accountId: row.accountId,
    role: row.role as MarketplaceRole,
    displayName: row.displayName,
    organization: row.organization,
    country: row.country,
    businessContact: row.businessContact,
    website: row.website,
    businessType: row.businessType,
    verificationStatus: row.verificationStatus as VerificationStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDataset(row: {
  id: string;
  ownerAccountId: string;
  title: string;
  description: string;
  status: string;
  qualityStatus: string;
  legalStatus: string;
  qualityWarnAccepted: boolean;
  qualityWarnAcceptedAt: Date | null;
  qualityWarnAcceptedBy: string | null;
  qualityWarnAcceptedReason: string | null;
  statusReason: string;
  proposedPriceCents: number | null;
  currency: string;
  commissionBps: number;
  schemaJson: string;
  coverageSummary: string;
  limitations: string;
  attributionNotice: string;
  independentlyVerifiedFields: boolean;
  rightsJson: string | null;
  rowCount: number | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): MarketplaceDataset {
  let rights: RightsAttestation | null = null;
  if (row.rightsJson) {
    try {
      rights = JSON.parse(row.rightsJson) as RightsAttestation;
    } catch {
      rights = null;
    }
  }
  return {
    id: row.id,
    ownerAccountId: row.ownerAccountId,
    title: row.title,
    description: row.description,
    status: row.status as DatasetStatus,
    qualityStatus: row.qualityStatus as QualityStatus,
    legalStatus: row.legalStatus as LegalStatus,
    qualityWarnAccepted: row.qualityWarnAccepted,
    qualityWarnAcceptedAt: iso(row.qualityWarnAcceptedAt),
    qualityWarnAcceptedBy: row.qualityWarnAcceptedBy,
    qualityWarnAcceptedReason: row.qualityWarnAcceptedReason,
    statusReason: row.statusReason,
    proposedPriceCents: row.proposedPriceCents,
    currency: "USD",
    commissionBps: row.commissionBps,
    schemaJson: row.schemaJson,
    coverageSummary: row.coverageSummary,
    limitations: row.limitations,
    attributionNotice: row.attributionNotice,
    independentlyVerifiedFields: false,
    rights,
    rowCount: row.rowCount,
    publishedAt: iso(row.publishedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapImport(row: {
  id: string;
  datasetId: string;
  ownerAccountId: string;
  status: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  storageKey: string;
  estimatedRows: number | null;
  processedRows: number;
  errorMessage: string | null;
  fieldMappingJson: string;
  createdAt: Date;
  updatedAt: Date;
}): MarketplaceImport {
  return {
    id: row.id,
    datasetId: row.datasetId,
    ownerAccountId: row.ownerAccountId,
    status: row.status as MarketplaceImport["status"],
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    storageKey: row.storageKey,
    estimatedRows: row.estimatedRows,
    processedRows: row.processedRows,
    errorMessage: row.errorMessage,
    fieldMappingJson: row.fieldMappingJson,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function upsertScanReport(
  db: PrismaClient,
  datasetId: string,
  kind: "quality" | "rights" | "pipeline" | "product",
  status: string,
  report: unknown,
) {
  const reportJson = JSON.stringify(report);
  await db.noroDataMarketplaceScanReport.upsert({
    where: { datasetId_kind: { datasetId, kind } },
    create: {
      id: nid("mscan"),
      datasetId,
      kind,
      status,
      reportJson,
    },
    update: {
      status,
      reportJson,
    },
  });
}

async function getScanReport<T>(
  db: PrismaClient,
  datasetId: string,
  kind: "quality" | "rights" | "pipeline" | "product",
): Promise<T | null> {
  const row = await db.noroDataMarketplaceScanReport.findUnique({
    where: { datasetId_kind: { datasetId, kind } },
  });
  if (!row) return null;
  try {
    return JSON.parse(row.reportJson) as T;
  } catch {
    return null;
  }
}

/**
 * Durable marketplace repository backed by NoroDataMarketplace* Prisma models.
 * Raw upload bytes stay on disk under NORO_DATA_ROOT/marketplace — never in DB rows.
 */
export function createPrismaMarketplaceRepository(db: PrismaClient): MarketplaceRepository {
  return {
    async upsertProfile(input) {
      const existing = await db.noroDataMarketplaceProfile.findUnique({
        where: { accountId: input.accountId },
      });
      if (existing) {
        const row = await db.noroDataMarketplaceProfile.update({
          where: { accountId: input.accountId },
          data: {
            role: input.role,
            displayName: input.displayName,
            organization: input.organization,
            country: input.country,
            businessContact: input.businessContact,
            website: input.website,
            businessType: input.businessType,
            verificationStatus: input.verificationStatus,
          },
        });
        return mapProfile(row);
      }
      const row = await db.noroDataMarketplaceProfile.create({
        data: {
          id: input.id || nid("mprof"),
          accountId: input.accountId,
          role: input.role,
          displayName: input.displayName,
          organization: input.organization,
          country: input.country,
          businessContact: input.businessContact,
          website: input.website,
          businessType: input.businessType,
          verificationStatus: input.verificationStatus,
        },
      });
      return mapProfile(row);
    },

    async getProfileByAccount(accountId) {
      const row = await db.noroDataMarketplaceProfile.findUnique({ where: { accountId } });
      return row ? mapProfile(row) : null;
    },

    async listProfiles() {
      const rows = await db.noroDataMarketplaceProfile.findMany({ orderBy: { createdAt: "asc" } });
      return rows.map(mapProfile);
    },

    async createDataset(input) {
      const row = await db.noroDataMarketplaceDataset.create({
        data: {
          id: input.id,
          ownerAccountId: input.ownerAccountId,
          title: input.title,
          description: input.description,
          status: input.status,
          qualityStatus: input.qualityStatus,
          legalStatus: input.legalStatus,
          qualityWarnAccepted: input.qualityWarnAccepted,
          qualityWarnAcceptedAt: input.qualityWarnAcceptedAt
            ? new Date(input.qualityWarnAcceptedAt)
            : null,
          qualityWarnAcceptedBy: input.qualityWarnAcceptedBy,
          qualityWarnAcceptedReason: input.qualityWarnAcceptedReason,
          statusReason: input.statusReason,
          proposedPriceCents: input.proposedPriceCents,
          currency: input.currency,
          commissionBps: input.commissionBps,
          schemaJson: input.schemaJson,
          coverageSummary: input.coverageSummary,
          limitations: input.limitations,
          attributionNotice: input.attributionNotice,
          independentlyVerifiedFields: false,
          rightsJson: input.rights ? JSON.stringify(input.rights) : null,
          rowCount: input.rowCount,
          publishedAt: null,
        },
      });
      return mapDataset(row);
    },

    async updateDataset(datasetId, patch) {
      const prev = await db.noroDataMarketplaceDataset.findUnique({ where: { id: datasetId } });
      if (!prev) return null;
      const data: Record<string, unknown> = {};
      const keys = [
        "title",
        "description",
        "status",
        "qualityStatus",
        "legalStatus",
        "qualityWarnAccepted",
        "qualityWarnAcceptedBy",
        "qualityWarnAcceptedReason",
        "statusReason",
        "proposedPriceCents",
        "currency",
        "commissionBps",
        "schemaJson",
        "coverageSummary",
        "limitations",
        "attributionNotice",
        "rowCount",
      ] as const;
      for (const k of keys) {
        if (k in patch && patch[k] !== undefined) data[k] = patch[k];
      }
      if ("qualityWarnAcceptedAt" in patch) {
        data.qualityWarnAcceptedAt = patch.qualityWarnAcceptedAt
          ? new Date(patch.qualityWarnAcceptedAt)
          : null;
      }
      if ("publishedAt" in patch) {
        data.publishedAt = patch.publishedAt ? new Date(patch.publishedAt) : null;
      }
      if ("rights" in patch) {
        data.rightsJson = patch.rights ? JSON.stringify(patch.rights) : null;
      }
      const row = await db.noroDataMarketplaceDataset.update({
        where: { id: datasetId },
        data,
      });
      return mapDataset(row);
    },

    async getDataset(datasetId) {
      const row = await db.noroDataMarketplaceDataset.findUnique({ where: { id: datasetId } });
      return row ? mapDataset(row) : null;
    },

    async listDatasetsByOwner(ownerAccountId) {
      const rows = await db.noroDataMarketplaceDataset.findMany({
        where: { ownerAccountId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapDataset);
    },

    async listPublishedDatasets() {
      const rows = await db.noroDataMarketplaceDataset.findMany({
        where: { status: "PUBLISHED" },
        orderBy: { publishedAt: "desc" },
      });
      return rows.map(mapDataset);
    },

    async listReviewQueue() {
      const rows = await db.noroDataMarketplaceDataset.findMany({
        where: { status: { in: ["REVIEW_REQUIRED", "SCANNING", "APPROVED", "UPLOADED"] } },
        orderBy: { updatedAt: "desc" },
      });
      return rows.map(mapDataset);
    },

    async createImport(row) {
      const created = await db.noroDataMarketplaceImport.create({
        data: {
          id: row.id,
          datasetId: row.datasetId,
          ownerAccountId: row.ownerAccountId,
          status: row.status,
          originalFilename: row.originalFilename,
          mimeType: row.mimeType,
          byteSize: row.byteSize,
          storageKey: row.storageKey,
          estimatedRows: row.estimatedRows,
          processedRows: row.processedRows,
          errorMessage: row.errorMessage,
          fieldMappingJson: row.fieldMappingJson,
        },
      });
      return mapImport(created);
    },

    async updateImport(id, patch) {
      const prev = await db.noroDataMarketplaceImport.findUnique({ where: { id } });
      if (!prev) return null;
      const data: Record<string, unknown> = {};
      for (const k of [
        "status",
        "estimatedRows",
        "processedRows",
        "errorMessage",
        "fieldMappingJson",
        "originalFilename",
        "mimeType",
        "byteSize",
        "storageKey",
      ] as const) {
        if (k in patch && patch[k] !== undefined) data[k] = patch[k];
      }
      const row = await db.noroDataMarketplaceImport.update({ where: { id }, data });
      return mapImport(row);
    },

    async getImport(id) {
      const row = await db.noroDataMarketplaceImport.findUnique({ where: { id } });
      return row ? mapImport(row) : null;
    },

    async listImportsForDataset(datasetId) {
      const rows = await db.noroDataMarketplaceImport.findMany({
        where: { datasetId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapImport);
    },

    async saveQualityReport(report) {
      await upsertScanReport(db, report.datasetId, "quality", report.status, report);
    },

    async getQualityReport(datasetId) {
      return getScanReport<QualityReport>(db, datasetId, "quality");
    },

    async saveRightsReport(report) {
      await upsertScanReport(db, report.datasetId, "rights", report.status, report);
    },

    async getRightsReport(datasetId) {
      return getScanReport<RightsReport>(db, datasetId, "rights");
    },

    async savePipelineReport(report) {
      await upsertScanReport(db, report.datasetId, "pipeline", report.ownerDecision, report);
    },

    async getPipelineReport(datasetId) {
      return getScanReport<PipelineReport>(db, datasetId, "pipeline");
    },

    async saveProductListing(listing) {
      await upsertScanReport(db, listing.datasetId, "product", "draft", listing);
    },

    async getProductListing(datasetId) {
      return getScanReport<ProductListing>(db, datasetId, "product");
    },

    async appendAudit(event) {
      const row = await db.noroDataMarketplaceAudit.create({
        data: {
          id: event.id || nid("maud"),
          datasetId: event.datasetId || null,
          actorAccountId: event.actorAccountId,
          action: event.action,
          reason: event.reason,
          fromStatus: event.fromStatus,
          toStatus: event.toStatus,
        },
      });
      return {
        id: row.id,
        datasetId: row.datasetId,
        actorAccountId: row.actorAccountId,
        action: row.action,
        reason: row.reason,
        fromStatus: row.fromStatus,
        toStatus: row.toStatus,
        createdAt: row.createdAt.toISOString(),
      } satisfies MarketplaceAuditEvent;
    },

    async listAudit(datasetId) {
      const rows = await db.noroDataMarketplaceAudit.findMany({
        where: { datasetId },
        orderBy: { createdAt: "asc" },
      });
      return rows.map((row) => ({
        id: row.id,
        datasetId: row.datasetId,
        actorAccountId: row.actorAccountId,
        action: row.action,
        reason: row.reason,
        fromStatus: row.fromStatus,
        toStatus: row.toStatus,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async addEvidence(row) {
      const created = await db.noroDataMarketplaceEvidence.create({
        data: {
          id: row.id || nid("mev"),
          datasetId: row.datasetId,
          ownerAccountId: row.ownerAccountId,
          label: row.label,
          originalFilename: row.originalFilename,
          mimeType: row.mimeType,
          byteSize: row.byteSize,
          storageKey: row.storageKey,
        },
      });
      return {
        id: created.id,
        datasetId: created.datasetId,
        ownerAccountId: created.ownerAccountId,
        label: created.label,
        originalFilename: created.originalFilename,
        mimeType: created.mimeType,
        byteSize: created.byteSize,
        storageKey: created.storageKey,
        createdAt: created.createdAt.toISOString(),
      };
    },

    async listEvidence(datasetId) {
      const rows = await db.noroDataMarketplaceEvidence.findMany({
        where: { datasetId },
        orderBy: { createdAt: "asc" },
      });
      return rows.map((e) => ({
        id: e.id,
        datasetId: e.datasetId,
        ownerAccountId: e.ownerAccountId,
        label: e.label,
        originalFilename: e.originalFilename,
        mimeType: e.mimeType,
        byteSize: e.byteSize,
        storageKey: e.storageKey,
        createdAt: e.createdAt.toISOString(),
      }));
    },

    async createPurchaseIntent(row) {
      const created = await db.noroDataMarketplacePurchaseIntent.create({
        data: {
          id: row.id || nid("mpur"),
          datasetId: row.datasetId,
          buyerAccountId: row.buyerAccountId,
          status: row.status,
          termsAcceptedAt: row.termsAcceptedAt ? new Date(row.termsAcceptedAt) : null,
          amountCents: row.amountCents,
          externalRef: row.externalRef ?? null,
        },
      });
      return mapPurchase(created);
    },

    async updatePurchaseIntent(purchaseId, patch) {
      try {
        const created = await db.noroDataMarketplacePurchaseIntent.update({
          where: { id: purchaseId },
          data: {
            ...(patch.status != null ? { status: patch.status } : {}),
            ...(patch.termsAcceptedAt !== undefined
              ? {
                  termsAcceptedAt: patch.termsAcceptedAt
                    ? new Date(patch.termsAcceptedAt)
                    : null,
                }
              : {}),
            ...(patch.amountCents !== undefined ? { amountCents: patch.amountCents } : {}),
            ...(patch.externalRef !== undefined ? { externalRef: patch.externalRef } : {}),
          },
        });
        return mapPurchase(created);
      } catch {
        return null;
      }
    },

    async listPurchasesForBuyer(buyerAccountId) {
      const rows = await db.noroDataMarketplacePurchaseIntent.findMany({
        where: { buyerAccountId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapPurchase);
    },

    async listPurchasesForDataset(datasetId) {
      const rows = await db.noroDataMarketplacePurchaseIntent.findMany({
        where: { datasetId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapPurchase);
    },

    async getPurchaseIntent(purchaseId) {
      const created = await db.noroDataMarketplacePurchaseIntent.findUnique({
        where: { id: purchaseId },
      });
      return created ? mapPurchase(created) : null;
    },

    async getPurchaseByExternalRef(externalRef) {
      if (!externalRef) return null;
      const created = await db.noroDataMarketplacePurchaseIntent.findFirst({
        where: { externalRef },
        orderBy: { createdAt: "desc" },
      });
      return created ? mapPurchase(created) : null;
    },

    async getCompletedPurchase(buyerAccountId, datasetId) {
      const created = await db.noroDataMarketplacePurchaseIntent.findFirst({
        where: { buyerAccountId, datasetId, status: "COMPLETED" },
        orderBy: { createdAt: "desc" },
      });
      if (!created) return null;
      return mapPurchase(created);
    },
  };
}

function mapPurchase(created: {
  id: string;
  datasetId: string;
  buyerAccountId: string;
  status: string;
  termsAcceptedAt: Date | null;
  amountCents: number | null;
  externalRef?: string | null;
  createdAt: Date;
}): PurchaseIntent {
  return {
    id: created.id,
    datasetId: created.datasetId,
    buyerAccountId: created.buyerAccountId,
    status: created.status as PurchaseIntent["status"],
    termsAcceptedAt: created.termsAcceptedAt ? created.termsAcceptedAt.toISOString() : null,
    amountCents: created.amountCents,
    externalRef: created.externalRef ?? null,
    createdAt: created.createdAt.toISOString(),
  };
}
