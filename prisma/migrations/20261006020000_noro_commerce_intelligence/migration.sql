CREATE TABLE "NoroDataCommerceSignal" (
"signalId" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "storeId" TEXT NOT NULL,
"domainId" TEXT, "companyId" TEXT, "signalType" TEXT NOT NULL,
"signalVersion" TEXT NOT NULL, "ruleVersion" TEXT NOT NULL, "policyVersion" TEXT NOT NULL,
"generatedAt" TIMESTAMP(3) NOT NULL, "windowStart" TIMESTAMP(3) NOT NULL, "windowEnd" TIMESTAMP(3) NOT NULL,
"validFrom" TIMESTAMP(3) NOT NULL, "validUntil" TIMESTAMP(3),
"status" TEXT NOT NULL CHECK ("status" IN ('ACTIVE','EXPIRED','SUPERSEDED')),
"confidence" TEXT NOT NULL CHECK ("confidence" IN ('LOW','MEDIUM','HIGH')),
"severity" TEXT NOT NULL CHECK ("severity" IN ('LOW','MEDIUM','HIGH')),
"featureValues" JSONB NOT NULL,"observationIds" TEXT[] NOT NULL,"eventIds" TEXT[] NOT NULL,"evidenceIds" TEXT[] NOT NULL,
"explanationFacts" TEXT[] NOT NULL,"signalFingerprint" TEXT NOT NULL UNIQUE,"supersedesId" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL,"updatedAt" TIMESTAMP(3) NOT NULL,
FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId"),
FOREIGN KEY ("domainId") REFERENCES "NoroDataEntity"("id"),
FOREIGN KEY ("companyId") REFERENCES "NoroDataEntity"("id"),
FOREIGN KEY ("supersedesId") REFERENCES "NoroDataCommerceSignal"("signalId"),
CHECK ("windowEnd">"windowStart"), CHECK ("validUntil" IS NULL OR "validUntil">"validFrom")
);
CREATE INDEX "NoroDataCommerceSignal_accountId_storeId_status_windowEnd_idx" ON "NoroDataCommerceSignal"("accountId","storeId","status","windowEnd");
CREATE INDEX "NoroDataCommerceSignal_accountId_companyId_status_idx" ON "NoroDataCommerceSignal"("accountId","companyId","status");
CREATE FUNCTION commerce_signal_protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Signal history is append-only'; END IF;
 IF (to_jsonb(NEW)-'status'-'updatedAt') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updatedAt') THEN RAISE EXCEPTION 'Signal facts are immutable'; END IF;
 IF OLD."status"='SUPERSEDED' AND NEW."status"<>'SUPERSEDED' THEN RAISE EXCEPTION 'Supersession is permanent'; END IF;
 IF OLD."status"='EXPIRED' AND NEW."status"='ACTIVE' THEN RAISE EXCEPTION 'Expired signal cannot reactivate'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER commerce_signal_history BEFORE UPDATE OR DELETE ON "NoroDataCommerceSignal" FOR EACH ROW EXECUTE FUNCTION commerce_signal_protect_history();
