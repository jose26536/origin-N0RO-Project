-- Additive NORO Data Store + provider accounting + TEST payment grants.

CREATE TABLE IF NOT EXISTS "NoroDataRecord" (
    "id" TEXT NOT NULL,
    "capabilityId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "canonicalKey" TEXT NOT NULL,
    "sourceRecordId" TEXT,
    "payload" TEXT NOT NULL,
    "normalizedPayload" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "refreshedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "provenance" TEXT NOT NULL,
    "storagePolicy" TEXT NOT NULL,
    "redistributionPolicy" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "providerRequestId" TEXT,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataRecord_canonicalKey_key" ON "NoroDataRecord"("canonicalKey");
CREATE INDEX IF NOT EXISTS "NoroDataRecord_capabilityId_expiresAt_idx" ON "NoroDataRecord"("capabilityId", "expiresAt");
CREATE INDEX IF NOT EXISTS "NoroDataRecord_contentHash_idx" ON "NoroDataRecord"("contentHash");

CREATE TABLE IF NOT EXISTS "NoroDataAcquisition" (
    "id" TEXT NOT NULL,
    "canonicalKey" TEXT NOT NULL,
    "capabilityId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "coalesced" BOOLEAN NOT NULL DEFAULT false,
    "providerCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "NoroDataAcquisition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataAcquisition_canonicalKey_startedAt_idx" ON "NoroDataAcquisition"("canonicalKey", "startedAt");

CREATE TABLE IF NOT EXISTS "NoroDataProviderEvent" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "capabilityId" TEXT NOT NULL,
    "canonicalKey" TEXT NOT NULL,
    "costUsd" DOUBLE PRECISION NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataProviderEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataProviderEvent_providerId_createdAt_idx" ON "NoroDataProviderEvent"("providerId", "createdAt");
CREATE INDEX IF NOT EXISTS "NoroDataProviderEvent_kind_createdAt_idx" ON "NoroDataProviderEvent"("kind", "createdAt");

CREATE TABLE IF NOT EXISTS "NoroDataRefreshLock" (
    "canonicalKey" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataRefreshLock_pkey" PRIMARY KEY ("canonicalKey")
);

CREATE TABLE IF NOT EXISTS "NoroDataPayment" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "stripeEventId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataPayment_stripeEventId_key" ON "NoroDataPayment"("stripeEventId");
CREATE INDEX IF NOT EXISTS "NoroDataPayment_accountId_createdAt_idx" ON "NoroDataPayment"("accountId", "createdAt");

ALTER TABLE "NoroDataUsage" ADD COLUMN IF NOT EXISTS "origin" TEXT;
