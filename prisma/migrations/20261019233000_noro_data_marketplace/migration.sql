-- N0RO Data Marketplace (additive). Applied via scripts/apply-noro-data-sql.js (NoroData* tables).
-- Do not deploy to production until this SQL has been applied out-of-band.

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceProfile" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL UNIQUE,
  "role" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "organization" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "businessContact" TEXT NOT NULL,
  "website" TEXT,
  "businessType" TEXT NOT NULL,
  "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceProfile_role_idx" ON "NoroDataMarketplaceProfile"("role");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceDataset" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ownerAccountId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "qualityStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "legalStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "qualityWarnAccepted" BOOLEAN NOT NULL DEFAULT false,
  "qualityWarnAcceptedAt" TIMESTAMP(3),
  "qualityWarnAcceptedBy" TEXT,
  "qualityWarnAcceptedReason" TEXT,
  "statusReason" TEXT NOT NULL DEFAULT '',
  "proposedPriceCents" INTEGER,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "commissionBps" INTEGER NOT NULL DEFAULT 2000,
  "schemaJson" TEXT NOT NULL DEFAULT '[]',
  "coverageSummary" TEXT NOT NULL DEFAULT '',
  "limitations" TEXT NOT NULL DEFAULT '',
  "attributionNotice" TEXT NOT NULL DEFAULT '',
  "independentlyVerifiedFields" BOOLEAN NOT NULL DEFAULT false,
  "rightsJson" TEXT,
  "rowCount" INTEGER,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceDataset_owner_status_idx" ON "NoroDataMarketplaceDataset"("ownerAccountId", "status");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceDataset_status_idx" ON "NoroDataMarketplaceDataset"("status");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceImport" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "datasetId" TEXT NOT NULL,
  "ownerAccountId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "originalFilename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "estimatedRows" INTEGER,
  "processedRows" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "fieldMappingJson" TEXT NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceImport_datasetId_idx" ON "NoroDataMarketplaceImport"("datasetId");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceImport_ownerAccountId_idx" ON "NoroDataMarketplaceImport"("ownerAccountId");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceScanReport" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "datasetId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "reportJson" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataMarketplaceScanReport_datasetId_kind_key" ON "NoroDataMarketplaceScanReport"("datasetId", "kind");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceEvidence" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "datasetId" TEXT NOT NULL,
  "ownerAccountId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "originalFilename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceEvidence_datasetId_idx" ON "NoroDataMarketplaceEvidence"("datasetId");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplaceAudit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "datasetId" TEXT,
  "actorAccountId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceAudit_dataset_created_idx" ON "NoroDataMarketplaceAudit"("datasetId", "createdAt");

CREATE TABLE IF NOT EXISTS "NoroDataMarketplacePurchaseIntent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "datasetId" TEXT NOT NULL,
  "buyerAccountId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "termsAcceptedAt" TIMESTAMP(3),
  "amountCents" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataMarketplacePurchaseIntent_buyer_idx" ON "NoroDataMarketplacePurchaseIntent"("buyerAccountId");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplacePurchaseIntent_datasetId_idx" ON "NoroDataMarketplacePurchaseIntent"("datasetId");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceDataset_legalStatus_idx" ON "NoroDataMarketplaceDataset"("legalStatus");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceDataset_qualityStatus_idx" ON "NoroDataMarketplaceDataset"("qualityStatus");
CREATE INDEX IF NOT EXISTS "NoroDataMarketplaceAudit_actorAccountId_idx" ON "NoroDataMarketplaceAudit"("actorAccountId");

-- Referential integrity (idempotent). Additive only — no destructive DDL.
DO $$ BEGIN
  ALTER TABLE "NoroDataMarketplaceDataset"
    ADD CONSTRAINT "NoroDataMarketplaceDataset_ownerAccountId_fkey"
    FOREIGN KEY ("ownerAccountId") REFERENCES "NoroDataMarketplaceProfile"("accountId")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "NoroDataMarketplaceImport"
    ADD CONSTRAINT "NoroDataMarketplaceImport_datasetId_fkey"
    FOREIGN KEY ("datasetId") REFERENCES "NoroDataMarketplaceDataset"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "NoroDataMarketplaceEvidence"
    ADD CONSTRAINT "NoroDataMarketplaceEvidence_datasetId_fkey"
    FOREIGN KEY ("datasetId") REFERENCES "NoroDataMarketplaceDataset"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "NoroDataMarketplaceAudit"
    ADD CONSTRAINT "NoroDataMarketplaceAudit_datasetId_fkey"
    FOREIGN KEY ("datasetId") REFERENCES "NoroDataMarketplaceDataset"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Optional checkout correlation (additive; safe if column already exists).
ALTER TABLE "NoroDataMarketplacePurchaseIntent"
  ADD COLUMN IF NOT EXISTS "externalRef" TEXT;
