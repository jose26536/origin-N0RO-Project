-- AlterTable
ALTER TABLE "NoroDataCommerceStore" ADD COLUMN     "canonicalDomain" TEXT,
ADD COLUMN     "crawlFailureReason" TEXT,
ADD COLUMN     "crawlInterval" INTEGER NOT NULL DEFAULT 86400,
ADD COLUMN     "crawlStatus" TEXT NOT NULL DEFAULT 'IDLE',
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "discoverySource" TEXT NOT NULL DEFAULT 'manual-public-import',
ADD COLUMN     "domainEntityId" TEXT,
ADD COLUMN     "firstObservedAt" TIMESTAMP(3),
ADD COLUMN     "lastObservedAt" TIMESTAMP(3),
ADD COLUMN     "lastSuccessfulCrawlAt" TIMESTAMP(3),
ADD COLUMN     "monitoringStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "nextCrawlAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "platform" TEXT NOT NULL DEFAULT 'shopify',
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'shopify-storefront-public';

-- Preserve explicit Phase 1 observations without silently enrolling them in new background collection.
UPDATE "NoroDataCommerceStore" SET "monitoringStatus"='PAUSED', "discoverySource"='legacy-explicit-observation';

-- AlterTable
ALTER TABLE "NoroDataCommerceSnapshot" ADD COLUMN     "completeness" TEXT NOT NULL DEFAULT 'UNKNOWN';

-- CreateTable
CREATE TABLE "NoroDataCommerceJob" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'QUEUED',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "NoroDataCommerceJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoroDataCommerceAttempt" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "failureReason" TEXT,
    "completeness" TEXT NOT NULL DEFAULT 'UNKNOWN',

    CONSTRAINT "NoroDataCommerceAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoroDataCommerceObservation" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "value" JSONB NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "evidenceIds" TEXT[],
    "confidence" DOUBLE PRECISION NOT NULL,
    "reliability" TEXT NOT NULL,
    "completeness" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataCommerceObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoroDataCommerceChange" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "previousValue" JSONB NOT NULL,
    "newValue" JSONB NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL,
    "beforeObservationId" TEXT,
    "afterObservationId" TEXT NOT NULL,
    "evidenceIds" TEXT[],
    "ruleId" TEXT NOT NULL,
    "ruleVersion" TEXT NOT NULL,

    CONSTRAINT "NoroDataCommerceChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoroDataCommerceDiscoveryEvidence" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "contentHash" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "method" TEXT NOT NULL,

    CONSTRAINT "NoroDataCommerceDiscoveryEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NoroDataCommerceJob_state_dueAt_idx" ON "NoroDataCommerceJob"("state", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "NoroDataCommerceJob_accountId_storeId_key" ON "NoroDataCommerceJob"("accountId", "storeId");

-- CreateIndex
CREATE INDEX "NoroDataCommerceAttempt_accountId_storeId_startedAt_idx" ON "NoroDataCommerceAttempt"("accountId", "storeId", "startedAt");

-- CreateIndex
CREATE INDEX "NoroDataCommerceObservation_accountId_entityId_observedAt_idx" ON "NoroDataCommerceObservation"("accountId", "entityId", "observedAt");

-- CreateIndex
CREATE INDEX "NoroDataCommerceObservation_accountId_storeId_observedAt_idx" ON "NoroDataCommerceObservation"("accountId", "storeId", "observedAt");

-- CreateIndex
CREATE INDEX "NoroDataCommerceChange_accountId_storeId_detectedAt_idx" ON "NoroDataCommerceChange"("accountId", "storeId", "detectedAt");

-- CreateIndex
CREATE INDEX "NoroDataCommerceChange_accountId_entityId_detectedAt_idx" ON "NoroDataCommerceChange"("accountId", "entityId", "detectedAt");

-- CreateIndex
CREATE INDEX "NoroDataCommerceDiscoveryEvidence_accountId_storeId_idx" ON "NoroDataCommerceDiscoveryEvidence"("accountId", "storeId");

-- CreateIndex
CREATE INDEX "NoroDataCommerceStore_monitoringStatus_nextCrawlAt_idx" ON "NoroDataCommerceStore"("monitoringStatus", "nextCrawlAt");

-- CreateIndex
CREATE UNIQUE INDEX "NoroDataCommerceStore_accountId_canonicalDomain_key" ON "NoroDataCommerceStore"("accountId", "canonicalDomain");


-- Immutable observations and deterministic events. Corrections require new rows.
CREATE FUNCTION "noro_commerce_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Commerce history is append-only'; END;
$$;
CREATE TRIGGER "commerce_observation_immutable" BEFORE UPDATE OR DELETE ON "NoroDataCommerceObservation" FOR EACH ROW EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_change_immutable" BEFORE UPDATE OR DELETE ON "NoroDataCommerceChange" FOR EACH ROW EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_discovery_immutable" BEFORE UPDATE OR DELETE ON "NoroDataCommerceDiscoveryEvidence" FOR EACH ROW EXECUTE FUNCTION "noro_commerce_immutable"();
ALTER TABLE "NoroDataCommerceStore" ADD CONSTRAINT "commerce_store_statuses" CHECK ("monitoringStatus" IN ('ACTIVE','PAUSED','FAILED') AND "crawlStatus" IN ('IDLE','RUNNING','FAILED','BLOCKED') AND "crawlInterval" > 0);
ALTER TABLE "NoroDataCommerceSnapshot" ADD CONSTRAINT "commerce_snapshot_completeness" CHECK ("completeness" IN ('COMPLETE','PARTIAL','BLOCKED','UNKNOWN'));
ALTER TABLE "NoroDataCommerceObservation" ADD CONSTRAINT "commerce_observation_confidence" CHECK ("confidence" >= 0 AND "confidence" <= 1);

-- Composite references make tenant isolation an invariant at the persistence boundary.
CREATE UNIQUE INDEX "NoroDataCommerceStore_id_accountId_key" ON "NoroDataCommerceStore"("id","accountId");
CREATE UNIQUE INDEX "NoroDataCommerceSnapshot_id_accountId_storeId_key" ON "NoroDataCommerceSnapshot"("id","accountId","storeId");
CREATE UNIQUE INDEX "NoroDataCommerceObservation_id_accountId_storeId_key" ON "NoroDataCommerceObservation"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceStore" ADD CONSTRAINT "commerce_domain_entity_fk" FOREIGN KEY ("domainEntityId") REFERENCES "NoroDataEntity"("id") ON DELETE NO ACTION;
ALTER TABLE "NoroDataCommerceJob" ADD CONSTRAINT "commerce_job_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
ALTER TABLE "NoroDataCommerceAttempt" ADD CONSTRAINT "commerce_attempt_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
ALTER TABLE "NoroDataCommerceObservation" ADD CONSTRAINT "commerce_observation_snapshot_fk" FOREIGN KEY ("snapshotId","accountId","storeId") REFERENCES "NoroDataCommerceSnapshot"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceChange" ADD CONSTRAINT "commerce_change_before_fk" FOREIGN KEY ("beforeObservationId","accountId","storeId") REFERENCES "NoroDataCommerceObservation"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceChange" ADD CONSTRAINT "commerce_change_after_fk" FOREIGN KEY ("afterObservationId","accountId","storeId") REFERENCES "NoroDataCommerceObservation"("id","accountId","storeId");
ALTER TABLE "NoroDataCommerceDiscoveryEvidence" ADD CONSTRAINT "commerce_discovery_store_fk" FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId");
CREATE TRIGGER "commerce_snapshot_immutable" BEFORE UPDATE OR DELETE ON "NoroDataCommerceSnapshot" FOR EACH ROW EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_evidence_immutable" BEFORE UPDATE OR DELETE ON "NoroDataCommerceEvidence" FOR EACH ROW EXECUTE FUNCTION "noro_commerce_immutable"();

ALTER TABLE "NoroDataCommerceAttempt" ADD CONSTRAINT "commerce_attempt_completeness" CHECK ("completeness" IN ('COMPLETE','PARTIAL','BLOCKED','UNKNOWN'));
CREATE TRIGGER "commerce_observation_no_truncate" BEFORE TRUNCATE ON "NoroDataCommerceObservation" FOR EACH STATEMENT EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_change_no_truncate" BEFORE TRUNCATE ON "NoroDataCommerceChange" FOR EACH STATEMENT EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_discoveryevidence_no_truncate" BEFORE TRUNCATE ON "NoroDataCommerceDiscoveryEvidence" FOR EACH STATEMENT EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_snapshot_no_truncate" BEFORE TRUNCATE ON "NoroDataCommerceSnapshot" FOR EACH STATEMENT EXECUTE FUNCTION "noro_commerce_immutable"();
CREATE TRIGGER "commerce_evidence_no_truncate" BEFORE TRUNCATE ON "NoroDataCommerceEvidence" FOR EACH STATEMENT EXECUTE FUNCTION "noro_commerce_immutable"();
