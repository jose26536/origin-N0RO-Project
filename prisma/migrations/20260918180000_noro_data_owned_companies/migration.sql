-- Additive owned canonical company snapshot. Safe to re-run. Does not replace NoroDataEntity.
CREATE TABLE IF NOT EXISTS "NoroOwnedCompany" (
    "id" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "companyClass" TEXT NOT NULL,
    "domain" TEXT,
    "sourceCount" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NoroOwnedCompany_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroOwnedCompany_canonicalId_key" ON "NoroOwnedCompany"("canonicalId");
CREATE INDEX IF NOT EXISTS "NoroOwnedCompany_companyClass_idx" ON "NoroOwnedCompany"("companyClass");
CREATE INDEX IF NOT EXISTS "NoroOwnedCompany_domain_idx" ON "NoroOwnedCompany"("domain");
