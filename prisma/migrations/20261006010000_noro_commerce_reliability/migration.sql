-- Local-only Phase 1D-FIX migration. Applying this to production is not authorized.
-- Unknown units are never stored as monetary facts. Existing known prices are unchanged.
ALTER TABLE "NoroDataCommerceProduct" ALTER COLUMN "price" DROP NOT NULL, ALTER COLUMN "currency" DROP NOT NULL;
ALTER TABLE "NoroDataCommerceProduct" ADD CONSTRAINT "commerce_price_currency_pair" CHECK (("price" IS NULL AND "currency" IS NULL) OR ("price" IS NOT NULL AND "currency" IS NOT NULL AND "currency" ~ '^[A-Z]{3}$'));
CREATE TABLE "NoroDataCommerceCrawlLease" (
 "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "storeId" TEXT NOT NULL,
 "token" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "commerce_crawl_lease_expiry" ON "NoroDataCommerceCrawlLease" ("expiresAt");
-- Durable, idempotent staging is deliberately separate from immutable published history.
CREATE TABLE "NoroDataCommerceIngestBatch" (
 "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "ingestId" TEXT NOT NULL,
 "ordinal" INTEGER NOT NULL, "contentHash" TEXT NOT NULL, "payload" JSONB NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("accountId", "ingestId", "ordinal")
);
CREATE TABLE "NoroDataCommerceEvidencePart" (
 "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "ingestId" TEXT NOT NULL,
 "evidenceId" TEXT NOT NULL, "ordinal" INTEGER NOT NULL, "contentHash" TEXT NOT NULL,
 "metadata" JSONB NOT NULL, "body" TEXT NOT NULL,
 UNIQUE ("accountId", "ingestId", "evidenceId", "ordinal")
);
CREATE TABLE "NoroDataCommerceStoreAlias" (
 "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "storeId" TEXT NOT NULL,
 "domain" TEXT NOT NULL, "evidenceIds" TEXT[] NOT NULL,
 UNIQUE ("accountId","domain"),
 FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore" ("id","accountId")
);
