-- Additive YouTube / provider quota accounting. Safe on existing NoroDataProviderEvent rows.
ALTER TABLE "NoroDataProviderEvent" ADD COLUMN IF NOT EXISTS "quotaUnits" INTEGER NOT NULL DEFAULT 0;
