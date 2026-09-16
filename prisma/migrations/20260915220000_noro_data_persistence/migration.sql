-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'sandbox',
    "creditBalance" INTEGER NOT NULL DEFAULT 0,
    "killSwitch" BOOLEAN NOT NULL DEFAULT false,
    "expansionFlag" TEXT,
    "paidCentsLifetime" INTEGER NOT NULL DEFAULT 0,
    "external" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataAccount_email_key" ON "NoroDataAccount"("email");

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataApiKey" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataApiKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataApiKey_hash_key" ON "NoroDataApiKey"("hash");
CREATE INDEX IF NOT EXISTS "NoroDataApiKey_accountId_idx" ON "NoroDataApiKey"("accountId");

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataLedger" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "endpoint" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataLedger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataLedger_accountId_createdAt_idx" ON "NoroDataLedger"("accountId", "createdAt");

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataUsage" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "cogsUsd" DOUBLE PRECISION NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "cacheHit" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataUsage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataUsage_accountId_createdAt_idx" ON "NoroDataUsage"("accountId", "createdAt");
CREATE INDEX IF NOT EXISTS "NoroDataUsage_endpoint_createdAt_idx" ON "NoroDataUsage"("endpoint", "createdAt");

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataTicket" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "reply" TEXT,
    "firstResponseAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataTicket_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataTicket_accountId_createdAt_idx" ON "NoroDataTicket"("accountId", "createdAt");

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataKillSwitch" (
    "id" TEXT NOT NULL,
    "on" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataKillSwitch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoroDataRateWindow" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "window" INTEGER NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataRateWindow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataRateWindow_bucket_window_key" ON "NoroDataRateWindow"("bucket", "window");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'NoroDataApiKey_accountId_fkey'
  ) THEN
    ALTER TABLE "NoroDataApiKey"
      ADD CONSTRAINT "NoroDataApiKey_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'NoroDataLedger_accountId_fkey'
  ) THEN
    ALTER TABLE "NoroDataLedger"
      ADD CONSTRAINT "NoroDataLedger_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'NoroDataUsage_accountId_fkey'
  ) THEN
    ALTER TABLE "NoroDataUsage"
      ADD CONSTRAINT "NoroDataUsage_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'NoroDataTicket_accountId_fkey'
  ) THEN
    ALTER TABLE "NoroDataTicket"
      ADD CONSTRAINT "NoroDataTicket_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
