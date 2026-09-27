-- NORO Verify entitlement columns on NoroDataAccount (additive, safe).
ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "verifyPaid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "verifyChecksRemaining" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "verifyPeriodEnd" TIMESTAMP(3);
