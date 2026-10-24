import { randomBytes } from "node:crypto";
import type {
  MarketplaceAuditEvent,
  MarketplaceDataset,
  MarketplaceEvidence,
  MarketplaceImport,
  MarketplaceProfile,
  MarketplaceRepository,
  PipelineReport,
  ProductListing,
  PurchaseIntent,
  QualityReport,
  RightsReport,
} from "./types";

function id(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function now() {
  return new Date().toISOString();
}

export function createMemoryMarketplaceRepository(): MarketplaceRepository {
  const profiles = new Map<string, MarketplaceProfile>();
  const byAccount = new Map<string, string>();
  const datasets = new Map<string, MarketplaceDataset>();
  const imports = new Map<string, MarketplaceImport>();
  const quality = new Map<string, QualityReport>();
  const rights = new Map<string, RightsReport>();
  const pipelines = new Map<string, PipelineReport>();
  const products = new Map<string, ProductListing>();
  const audits = new Map<string, MarketplaceAuditEvent[]>();
  const evidence = new Map<string, MarketplaceEvidence[]>();
  const purchases = new Map<string, PurchaseIntent>();
  const auditKey = (datasetId: string | null) => datasetId ?? "__profile__";

  return {
    async upsertProfile(input) {
      const existingId = byAccount.get(input.accountId);
      const ts = now();
      if (existingId && profiles.has(existingId)) {
        const prev = profiles.get(existingId)!;
        const next = { ...prev, ...input, id: prev.id, accountId: prev.accountId, updatedAt: ts };
        profiles.set(prev.id, next);
        return next;
      }
      const row: MarketplaceProfile = {
        id: input.id || id("mprof"),
        accountId: input.accountId,
        role: input.role,
        displayName: input.displayName,
        organization: input.organization,
        country: input.country,
        businessContact: input.businessContact,
        website: input.website,
        businessType: input.businessType,
        verificationStatus: input.verificationStatus,
        createdAt: ts,
        updatedAt: ts,
      };
      profiles.set(row.id, row);
      byAccount.set(row.accountId, row.id);
      return row;
    },
    async getProfileByAccount(accountId) {
      const pid = byAccount.get(accountId);
      return pid ? profiles.get(pid) ?? null : null;
    },
    async listProfiles() {
      return [...profiles.values()];
    },
    async createDataset(input) {
      const ts = now();
      const row: MarketplaceDataset = { ...input, publishedAt: null, createdAt: ts, updatedAt: ts };
      datasets.set(row.id, row);
      return row;
    },
    async updateDataset(datasetId, patch) {
      const prev = datasets.get(datasetId);
      if (!prev) return null;
      const next = { ...prev, ...patch, id: prev.id, ownerAccountId: prev.ownerAccountId, updatedAt: now() };
      datasets.set(datasetId, next);
      return next;
    },
    async getDataset(datasetId) {
      return datasets.get(datasetId) ?? null;
    },
    async listDatasetsByOwner(ownerAccountId) {
      return [...datasets.values()].filter((d) => d.ownerAccountId === ownerAccountId);
    },
    async listPublishedDatasets() {
      return [...datasets.values()].filter((d) => d.status === "PUBLISHED");
    },
    async listReviewQueue() {
      return [...datasets.values()].filter((d) =>
        ["REVIEW_REQUIRED", "SCANNING", "APPROVED", "UPLOADED"].includes(d.status),
      );
    },
    async createImport(row) {
      const ts = now();
      const full = { ...row, createdAt: ts, updatedAt: ts };
      imports.set(full.id, full);
      return full;
    },
    async updateImport(importId, patch) {
      const prev = imports.get(importId);
      if (!prev) return null;
      const next = { ...prev, ...patch, id: prev.id, updatedAt: now() };
      imports.set(importId, next);
      return next;
    },
    async getImport(importId) {
      return imports.get(importId) ?? null;
    },
    async listImportsForDataset(datasetId) {
      return [...imports.values()].filter((i) => i.datasetId === datasetId);
    },
    async saveQualityReport(report) {
      quality.set(report.datasetId, report);
    },
    async getQualityReport(datasetId) {
      return quality.get(datasetId) ?? null;
    },
    async saveRightsReport(report) {
      rights.set(report.datasetId, report);
    },
    async getRightsReport(datasetId) {
      return rights.get(datasetId) ?? null;
    },
    async savePipelineReport(report) {
      pipelines.set(report.datasetId, report);
    },
    async getPipelineReport(datasetId) {
      return pipelines.get(datasetId) ?? null;
    },
    async saveProductListing(listing) {
      products.set(listing.datasetId, listing);
    },
    async getProductListing(datasetId) {
      return products.get(datasetId) ?? null;
    },
    async appendAudit(event) {
      const row: MarketplaceAuditEvent = {
        id: event.id || id("maud"),
        datasetId: event.datasetId ?? null,
        actorAccountId: event.actorAccountId,
        action: event.action,
        reason: event.reason,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        createdAt: now(),
      };
      const key = auditKey(row.datasetId);
      const list = audits.get(key) ?? [];
      list.push(row);
      audits.set(key, list);
      return row;
    },
    async listAudit(datasetId) {
      return [...(audits.get(auditKey(datasetId)) ?? [])];
    },
    async addEvidence(row) {
      const full: MarketplaceEvidence = {
        id: row.id || id("mev"),
        datasetId: row.datasetId,
        ownerAccountId: row.ownerAccountId,
        label: row.label,
        originalFilename: row.originalFilename,
        mimeType: row.mimeType,
        byteSize: row.byteSize,
        storageKey: row.storageKey,
        createdAt: now(),
      };
      const list = evidence.get(full.datasetId) ?? [];
      list.push(full);
      evidence.set(full.datasetId, list);
      return full;
    },
    async listEvidence(datasetId) {
      return [...(evidence.get(datasetId) ?? [])];
    },
    async createPurchaseIntent(row) {
      const full: PurchaseIntent = {
        id: row.id || id("mpur"),
        datasetId: row.datasetId,
        buyerAccountId: row.buyerAccountId,
        status: row.status,
        termsAcceptedAt: row.termsAcceptedAt,
        amountCents: row.amountCents,
        externalRef: row.externalRef ?? null,
        createdAt: now(),
      };
      purchases.set(full.id, full);
      return full;
    },
    async updatePurchaseIntent(purchaseId, patch) {
      const prev = purchases.get(purchaseId);
      if (!prev) return null;
      const next = { ...prev, ...patch, id: prev.id, createdAt: prev.createdAt };
      purchases.set(purchaseId, next);
      return next;
    },
    async listPurchasesForBuyer(buyerAccountId) {
      return [...purchases.values()].filter((p) => p.buyerAccountId === buyerAccountId);
    },
    async listPurchasesForDataset(datasetId) {
      return [...purchases.values()].filter((p) => p.datasetId === datasetId);
    },
    async getPurchaseIntent(purchaseId) {
      return purchases.get(purchaseId) ?? null;
    },
    async getPurchaseByExternalRef(externalRef) {
      if (!externalRef) return null;
      return [...purchases.values()].find((p) => p.externalRef === externalRef) ?? null;
    },
    async getCompletedPurchase(buyerAccountId, datasetId) {
      return (
        [...purchases.values()].find(
          (p) =>
            p.buyerAccountId === buyerAccountId &&
            p.datasetId === datasetId &&
            p.status === "COMPLETED",
        ) ?? null
      );
    },
  };
}

let memoryRepo: MarketplaceRepository | null = null;

export function getMemoryMarketplaceRepository(): MarketplaceRepository {
  if (!memoryRepo) memoryRepo = createMemoryMarketplaceRepository();
  return memoryRepo;
}

export function resetMemoryMarketplaceRepository(): void {
  memoryRepo = createMemoryMarketplaceRepository();
}
