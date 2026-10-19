-- Additive: separate contact product table. Safe to apply on scratch registry DBs.
CREATE TABLE IF NOT EXISTS "NoroRegistryContact" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "contactType" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "verifiedAt" TIMESTAMP(3),
  "sourceCode" TEXT NOT NULL,
  "sourceUrl" TEXT,
  "sourceRecordId" TEXT,
  "licenceId" TEXT NOT NULL,
  "retrievedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NoroRegistryContact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroRegistryContact_companyId_contactType_value_key"
  ON "NoroRegistryContact"("companyId", "contactType", "value");
CREATE INDEX IF NOT EXISTS "NoroRegistryContact_companyId_idx" ON "NoroRegistryContact"("companyId");
CREATE INDEX IF NOT EXISTS "NoroRegistryContact_contactType_status_idx"
  ON "NoroRegistryContact"("contactType", "status");
