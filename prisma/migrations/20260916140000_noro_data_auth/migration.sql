-- Additive password hashes + Stripe webhook receipt log for NORO Data.

ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;

CREATE TABLE IF NOT EXISTS "NoroDataWebhookEvent" (
    "id" TEXT NOT NULL,
    "stripeEventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "livemode" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataWebhookEvent_stripeEventId_key" ON "NoroDataWebhookEvent"("stripeEventId");
CREATE INDEX IF NOT EXISTS "NoroDataWebhookEvent_createdAt_idx" ON "NoroDataWebhookEvent"("createdAt");
