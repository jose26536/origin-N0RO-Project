-- Rollback (manual; Prisma has no down migrations). Drops only the new tables; pg_trgm left in place (may be used elsewhere).
DROP TABLE IF EXISTS "NoroRegistryPreviousName";
DROP TABLE IF EXISTS "NoroRegistryCompany";
