-- Customer-funded acquisition margin ledger. Additive; does not rewrite usage.
CREATE TABLE IF NOT EXISTS "NoroDataMarginLedger" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "providerUnits" INTEGER NOT NULL DEFAULT 0,
    "providerCostUsd" DOUBLE PRECISION NOT NULL,
    "customerCreditsCharged" INTEGER NOT NULL,
    "customerRevenueUsd" DOUBLE PRECISION NOT NULL,
    "grossMarginUsd" DOUBLE PRECISION NOT NULL,
    "grossMarginPercent" DOUBLE PRECISION,
    "storeHit" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataMarginLedger_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataMarginLedger_accountId_createdAt_idx" ON "NoroDataMarginLedger"("accountId", "createdAt");
CREATE INDEX IF NOT EXISTS "NoroDataMarginLedger_provider_createdAt_idx" ON "NoroDataMarginLedger"("provider", "createdAt");
CREATE INDEX IF NOT EXISTS "NoroDataMarginLedger_requestId_idx" ON "NoroDataMarginLedger"("requestId");
