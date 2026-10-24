-- Additive only. Safe to re-run. Do NOT apply to production without explicit authorization.
-- Adds checkout correlation column used by stripe_test webhook fulfillment.

ALTER TABLE "NoroDataMarketplacePurchaseIntent"
  ADD COLUMN IF NOT EXISTS "externalRef" TEXT;

CREATE INDEX IF NOT EXISTS "NoroDataMarketplacePurchaseIntent_externalRef_idx"
  ON "NoroDataMarketplacePurchaseIntent"("externalRef");
