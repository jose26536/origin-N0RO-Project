-- Manual rollback of multi-source columns (indexes first). Does not drop the base registry tables.
DROP INDEX IF EXISTS "NoroRegistryCompany_recordStatus_idx";
DROP INDEX IF EXISTS "NoroRegistryCompany_sourceCode_sourceRecordId_idx";
DROP INDEX IF EXISTS "NoroRegistryCompany_country_sourceCode_idx";
ALTER TABLE "NoroRegistryCompany" DROP COLUMN IF EXISTS "recordStatus";
ALTER TABLE "NoroRegistryCompany" DROP COLUMN IF EXISTS "lastSeenAt";
ALTER TABLE "NoroRegistryCompany" DROP COLUMN IF EXISTS "sourceRecordId";
ALTER TABLE "NoroRegistryCompany" DROP COLUMN IF EXISTS "sourceCode";
ALTER TABLE "NoroRegistryCompany" DROP COLUMN IF EXISTS "country";
