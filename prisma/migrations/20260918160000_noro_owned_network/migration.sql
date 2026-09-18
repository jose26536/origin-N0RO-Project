-- Additive owned-network agent/job tables. Safe to re-run.
CREATE TABLE IF NOT EXISTS "NoroOwnedAgentRun" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "agentType" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "input" TEXT NOT NULL DEFAULT '{}',
    "output" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "provenance" TEXT NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errors" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroOwnedAgentRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroOwnedAgentRun_agentType_startedAt_idx" ON "NoroOwnedAgentRun"("agentType", "startedAt");
CREATE INDEX IF NOT EXISTS "NoroOwnedAgentRun_status_startedAt_idx" ON "NoroOwnedAgentRun"("status", "startedAt");
CREATE INDEX IF NOT EXISTS "NoroOwnedAgentRun_jobId_idx" ON "NoroOwnedAgentRun"("jobId");

CREATE TABLE IF NOT EXISTS "NoroOwnedJob" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "cursor" TEXT NOT NULL,
    "fetched" INTEGER NOT NULL DEFAULT 0,
    "accepted" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ceiling" INTEGER NOT NULL,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NoroOwnedJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroOwnedJob_sourceId_status_idx" ON "NoroOwnedJob"("sourceId", "status");

CREATE TABLE IF NOT EXISTS "NoroOwnedDemand" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "queryHash" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NoroOwnedDemand_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroOwnedDemand_category_queryHash_key" ON "NoroOwnedDemand"("category", "queryHash");
