-- NORO Verify UK registry snapshot (verify_v1). Additive, rerunnable. Rollback: down.sql in this folder.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE IF NOT EXISTS "NoroRegistryCompany" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jurisdiction" TEXT NOT NULL,
  "companyNumber" TEXT NOT NULL,
  "legalName" TEXT NOT NULL,
  "nameNormalised" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "companyType" TEXT NOT NULL,
  "incorporationDate" TEXT,
  "registeredAddress" TEXT NOT NULL,
  "facts" TEXT NOT NULL DEFAULT '{}',
  "flags" TEXT NOT NULL DEFAULT '{}',
  "inConservative" BOOLEAN NOT NULL,
  "source" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "licenceId" TEXT NOT NULL,
  "snapshotDate" TEXT NOT NULL,
  "datasetTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Dataset membership tags (e.g. 'commercial_candidate' = release_candidate_v2, pending legal approval). Idempotent for tables created before this column existed.
ALTER TABLE "NoroRegistryCompany" ADD COLUMN IF NOT EXISTS "datasetTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE IF NOT EXISTS "NoroRegistryPreviousName" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyId" TEXT NOT NULL,
  "seq" INTEGER NOT NULL,
  "changeDate" TEXT,
  "name" TEXT NOT NULL,
  "nameNormalised" TEXT NOT NULL
);
-- Indexes are created after bulk load in the import script for speed; IF NOT EXISTS keeps this rerunnable.
CREATE UNIQUE INDEX IF NOT EXISTS "NoroRegistryCompany_jurisdiction_companyNumber_key" ON "NoroRegistryCompany"("jurisdiction","companyNumber");
CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_companyNumber_idx" ON "NoroRegistryCompany"("companyNumber");
CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_nameNormalised_idx" ON "NoroRegistryCompany"("nameNormalised");
CREATE INDEX IF NOT EXISTS "NoroRegistryCompany_nameNormalised_trgm" ON "NoroRegistryCompany" USING gin ("nameNormalised" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "NoroRegistryPreviousName_companyId_idx" ON "NoroRegistryPreviousName"("companyId");
CREATE INDEX IF NOT EXISTS "NoroRegistryPreviousName_nameNormalised_idx" ON "NoroRegistryPreviousName"("nameNormalised");
CREATE INDEX IF NOT EXISTS "NoroRegistryPreviousName_nameNormalised_trgm" ON "NoroRegistryPreviousName" USING gin ("nameNormalised" gin_trgm_ops);
-- REQUIRED deployment config (not applied here because the DB name differs per environment):
--   ALTER DATABASE <db> SET pg_trgm.similarity_threshold = 0.6;
-- Staging: default 0.3 gave fuzzy p95 2.8 s; 0.6 gave p95 186 ms with the same match results (170 vs 169 of 200).
