-- Additive unsubscribe / suppression tables for NORO Data production.
CREATE TABLE IF NOT EXISTS "NoroDataSuppression" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "contactRef" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "campaignId" TEXT,
    "suppressedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataSuppression_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataSuppression_accountId_email_key"
  ON "NoroDataSuppression"("accountId", "email");
CREATE INDEX IF NOT EXISTS "NoroDataSuppression_accountId_idx"
  ON "NoroDataSuppression"("accountId");
CREATE INDEX IF NOT EXISTS "NoroDataSuppression_contactRef_idx"
  ON "NoroDataSuppression"("contactRef");

CREATE TABLE IF NOT EXISTS "NoroDataUnsubscribeToken" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "contactRef" TEXT NOT NULL,
    "campaignId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataUnsubscribeToken_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NoroDataUnsubscribeToken_accountId_idx"
  ON "NoroDataUnsubscribeToken"("accountId");
CREATE INDEX IF NOT EXISTS "NoroDataUnsubscribeToken_expiresAt_idx"
  ON "NoroDataUnsubscribeToken"("expiresAt");
