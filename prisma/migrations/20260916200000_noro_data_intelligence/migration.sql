-- NORO intelligence graph: append-only snapshots, entities, joins, watchlists.
CREATE TABLE IF NOT EXISTS "NoroDataEntity" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "canonicalKey" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "storagePolicy" TEXT NOT NULL,
    "attributes" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataEntity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataEntity_canonicalKey_key" ON "NoroDataEntity"("canonicalKey");
CREATE INDEX IF NOT EXISTS "NoroDataEntity_type_source_idx" ON "NoroDataEntity"("type", "source");

CREATE TABLE IF NOT EXISTS "NoroDataRelationship" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence" TEXT NOT NULL DEFAULT '{}',
    "modelVersion" TEXT,
    "canonical" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataRelationship_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataRelationship_fromId_toId_kind_key" ON "NoroDataRelationship"("fromId", "toId", "kind");
CREATE INDEX IF NOT EXISTS "NoroDataRelationship_toId_kind_idx" ON "NoroDataRelationship"("toId", "kind");

CREATE TABLE IF NOT EXISTS "NoroDataSnapshot" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "provenance" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "acquisitionId" TEXT,
    "providerTimestamp" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataSnapshot_entityId_metric_observedAt_source_key" ON "NoroDataSnapshot"("entityId", "metric", "observedAt", "source");
CREATE INDEX IF NOT EXISTS "NoroDataSnapshot_entityId_metric_observedAt_idx" ON "NoroDataSnapshot"("entityId", "metric", "observedAt");

CREATE TABLE IF NOT EXISTS "NoroDataChangeEvent" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "metric" TEXT,
    "fromValue" DOUBLE PRECISION,
    "toValue" DOUBLE PRECISION,
    "fromSnapshotId" TEXT,
    "toSnapshotId" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "evidence" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataChangeEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataChangeEvent_entityId_observedAt_idx" ON "NoroDataChangeEvent"("entityId", "observedAt");
CREATE INDEX IF NOT EXISTS "NoroDataChangeEvent_kind_observedAt_idx" ON "NoroDataChangeEvent"("kind", "observedAt");

CREATE TABLE IF NOT EXISTS "NoroDataWatchlist" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataWatchlist_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataWatchlist_accountId_idx" ON "NoroDataWatchlist"("accountId");

CREATE TABLE IF NOT EXISTS "NoroDataWatchlistItem" (
    "id" TEXT NOT NULL,
    "watchlistId" TEXT NOT NULL,
    "targetKey" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataWatchlistItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoroDataWatchlistItem_watchlistId_targetKey_key" ON "NoroDataWatchlistItem"("watchlistId", "targetKey");

DO $$ BEGIN
  ALTER TABLE "NoroDataWatchlistItem" ADD CONSTRAINT "NoroDataWatchlistItem_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES "NoroDataWatchlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "NoroDataSignal" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "signals" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "inputObservationIds" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataSignal_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataSignal_entityId_createdAt_idx" ON "NoroDataSignal"("entityId", "createdAt");

CREATE TABLE IF NOT EXISTS "NoroDataRankingRow" (
    "id" TEXT NOT NULL,
    "rankingVersion" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "timeWindow" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "entityId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "explanation" TEXT NOT NULL,
    "inputObservationIds" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataRankingRow_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataRankingRow_rankingVersion_category_createdAt_idx" ON "NoroDataRankingRow"("rankingVersion", "category", "createdAt");

CREATE TABLE IF NOT EXISTS "NoroDataAgentRun" (
    "id" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "inputIds" TEXT NOT NULL,
    "outputIds" TEXT NOT NULL,
    "model" TEXT,
    "confidence" DOUBLE PRECISION,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "durationMs" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataAgentRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataAgentRun_agent_createdAt_idx" ON "NoroDataAgentRun"("agent", "createdAt");
