CREATE TABLE IF NOT EXISTS "NoroDataHold" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataHold_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataHold_accountId_createdAt_idx" ON "NoroDataHold"("accountId", "createdAt");
CREATE INDEX IF NOT EXISTS "NoroDataHold_idempotencyKey_idx" ON "NoroDataHold"("idempotencyKey");

CREATE TABLE IF NOT EXISTS "NoroDataIdempotency" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataIdempotency_pkey" PRIMARY KEY ("id")
);
