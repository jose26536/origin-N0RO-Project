CREATE TABLE "NoroDataCommerceAssessment" (
 "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "storeId" TEXT NOT NULL,
 "kind" TEXT NOT NULL CHECK ("kind" IN ('COMPARABILITY','COMPANY_RESOLUTION')),
 "observedAt" TIMESTAMP(3) NOT NULL, "payload" JSONB NOT NULL, "evidenceIds" TEXT[] NOT NULL,
 FOREIGN KEY ("storeId","accountId") REFERENCES "NoroDataCommerceStore"("id","accountId")
);
CREATE INDEX "NoroDataCommerceAssessment_account_store_kind_time" ON "NoroDataCommerceAssessment"("accountId","storeId","kind","observedAt");
CREATE FUNCTION noro_commerce_assessment_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Commerce assessments are append-only'; END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER noro_commerce_assessment_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON "NoroDataCommerceAssessment" FOR EACH STATEMENT EXECUTE FUNCTION noro_commerce_assessment_immutable();
