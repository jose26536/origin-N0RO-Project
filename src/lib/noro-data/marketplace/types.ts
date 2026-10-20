export const MARKETPLACE_ROLES = ["seller", "buyer", "admin"] as const;
export type MarketplaceRole = (typeof MARKETPLACE_ROLES)[number];

export const DATASET_STATUSES = [
  "UPLOADED",
  "SCANNING",
  "REVIEW_REQUIRED",
  "BLOCKED",
  "APPROVED",
  "PUBLISHED",
  "SUSPENDED",
] as const;
export type DatasetStatus = (typeof DATASET_STATUSES)[number];

export const QUALITY_STATUSES = ["PENDING", "PASS", "FAIL", "WARN"] as const;
export type QualityStatus = (typeof QUALITY_STATUSES)[number];

export const LEGAL_STATUSES = [
  "PENDING",
  "SELLER_CLAIMED",
  "EVIDENCE_REVIEW",
  "APPROVED",
  "REJECTED",
  "UNRESOLVED",
] as const;
export type LegalStatus = (typeof LEGAL_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "PENDING",
  "VERIFIED",
  "REJECTED",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type MarketplaceProfile = {
  id: string;
  accountId: string;
  role: MarketplaceRole;
  displayName: string;
  organization: string;
  country: string;
  businessContact: string;
  website: string | null;
  businessType: string;
  verificationStatus: VerificationStatus;
  createdAt: string;
  updatedAt: string;
};

export type RightsAttestation = {
  sourceName: string;
  ownershipAuthority: string;
  collectionMethod: string;
  licenceName: string;
  licenceUrl: string | null;
  dateCollected: string;
  updateFrequency: string;
  intendedResaleRights: string;
  redistributionPermitted: boolean | null;
  commercialUsePermitted: boolean | null;
  attributionRequired: boolean | null;
  derivativeWorksPermitted: boolean | null;
  sublicensingPermitted: boolean | null;
  containsPersonalData: boolean | null;
  sellerAttestationAccepted: boolean;
  notes: string;
};

export type MarketplaceDataset = {
  id: string;
  ownerAccountId: string;
  title: string;
  description: string;
  status: DatasetStatus;
  qualityStatus: QualityStatus;
  legalStatus: LegalStatus;
  /** Explicit audited acceptance of quality WARN. Independent of legal APPROVED. */
  qualityWarnAccepted: boolean;
  qualityWarnAcceptedAt: string | null;
  qualityWarnAcceptedBy: string | null;
  qualityWarnAcceptedReason: string | null;
  /** Safe human-readable explanation of current gate state. */
  statusReason: string;
  proposedPriceCents: number | null;
  currency: "USD";
  commissionBps: number;
  schemaJson: string;
  coverageSummary: string;
  limitations: string;
  attributionNotice: string;
  independentlyVerifiedFields: false;
  rights: RightsAttestation | null;
  rowCount: number | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MarketplaceImport = {
  id: string;
  datasetId: string;
  ownerAccountId: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  storageKey: string;
  estimatedRows: number | null;
  processedRows: number;
  errorMessage: string | null;
  fieldMappingJson: string;
  createdAt: string;
  updatedAt: string;
};

export type QualityReport = {
  datasetId: string;
  scoredAt: string;
  score: number;
  components: {
    completeness: number;
    uniqueness: number;
    typeConsistency: number;
    formatValidity: number;
    freshness: number;
    sensitivityPenalty: number;
  };
  rowCount: number;
  columnCount: number;
  columns: {
    name: string;
    inferredType: string;
    missingPct: number;
    duplicatePct: number;
    malformedPct: number;
    samplesRedacted: string[];
  }[];
  sensitiveFlags: string[];
  notes: string[];
  status: QualityStatus;
};

export type RightsReport = {
  datasetId: string;
  reviewedAt: string;
  status: LegalStatus;
  confirmedEvidence: string[];
  sellerClaims: string[];
  automatedHints: string[];
  unresolvedQuestions: string[];
  highRiskFlags: string[];
  requiresManualReview: boolean;
  notes: string[];
};

export type MarketplaceAuditEvent = {
  id: string;
  /** Null for profile-level / non-dataset audit rows. */
  datasetId: string | null;
  actorAccountId: string;
  action: string;
  reason: string;
  fromStatus: string | null;
  toStatus: string | null;
  createdAt: string;
};

export type MarketplaceEvidence = {
  id: string;
  datasetId: string;
  ownerAccountId: string;
  label: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  storageKey: string;
  createdAt: string;
};

export type PurchaseIntent = {
  id: string;
  datasetId: string;
  buyerAccountId: string;
  status: "DISABLED" | "PENDING_PAYMENT" | "COMPLETED";
  termsAcceptedAt: string | null;
  amountCents: number | null;
  createdAt: string;
};

export type MarketplaceRepository = {
  upsertProfile(input: Omit<MarketplaceProfile, "id" | "createdAt" | "updatedAt"> & { id?: string }): Promise<MarketplaceProfile>;
  getProfileByAccount(accountId: string): Promise<MarketplaceProfile | null>;
  listProfiles(): Promise<MarketplaceProfile[]>;
  createDataset(input: Omit<MarketplaceDataset, "createdAt" | "updatedAt" | "publishedAt">): Promise<MarketplaceDataset>;
  updateDataset(id: string, patch: Partial<MarketplaceDataset>): Promise<MarketplaceDataset | null>;
  getDataset(id: string): Promise<MarketplaceDataset | null>;
  listDatasetsByOwner(ownerAccountId: string): Promise<MarketplaceDataset[]>;
  listPublishedDatasets(): Promise<MarketplaceDataset[]>;
  listReviewQueue(): Promise<MarketplaceDataset[]>;
  createImport(row: Omit<MarketplaceImport, "createdAt" | "updatedAt">): Promise<MarketplaceImport>;
  updateImport(id: string, patch: Partial<MarketplaceImport>): Promise<MarketplaceImport | null>;
  getImport(id: string): Promise<MarketplaceImport | null>;
  listImportsForDataset(datasetId: string): Promise<MarketplaceImport[]>;
  saveQualityReport(report: QualityReport): Promise<void>;
  getQualityReport(datasetId: string): Promise<QualityReport | null>;
  saveRightsReport(report: RightsReport): Promise<void>;
  getRightsReport(datasetId: string): Promise<RightsReport | null>;
  appendAudit(event: Omit<MarketplaceAuditEvent, "id" | "createdAt"> & { id?: string }): Promise<MarketplaceAuditEvent>;
  listAudit(datasetId: string): Promise<MarketplaceAuditEvent[]>;
  addEvidence(row: Omit<MarketplaceEvidence, "createdAt" | "id"> & { id?: string }): Promise<MarketplaceEvidence>;
  listEvidence(datasetId: string): Promise<MarketplaceEvidence[]>;
  createPurchaseIntent(row: Omit<PurchaseIntent, "createdAt" | "id"> & { id?: string }): Promise<PurchaseIntent>;
};
