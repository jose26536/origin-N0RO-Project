-- Multi-source registry columns (UK Companies House + US SEC tickers). Additive / rerunnable.
-- Does not enable any feature flag. Rollback: down.sql in this folder.

ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "country" TEXT NOT NULL DEFAULT 'GB';
ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "sourceCode" TEXT NOT NULL DEFAULT 'uk_ch';
ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "sourceRecordId" TEXT;
ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3);
ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "recordStatus" TEXT NOT NULL DEFAULT 'active';

CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_country_sourceCode_idx"
  ON "NoroRegistryCompany"("country", "sourceCode");
CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_sourceCode_sourceRecordId_idx"
  ON "NoroRegistryCompany"("sourceCode", "sourceRecordId");
CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_recordStatus_idx"
  ON "NoroRegistryCompany"("recordStatus");
