-- Additive billing contracts and event receipts; existing data is never rewritten.
CREATE TABLE IF NOT EXISTS "NoroDataBillingCustomer" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL REFERENCES "NoroDataAccount"("id"),
  "mode" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  UNIQUE ("mode", "customerId")
);
CREATE TABLE IF NOT EXISTS "NoroDataBillingContract" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL REFERENCES "NoroDataAccount"("id"),
  "mode" TEXT NOT NULL,
  "product" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "NoroDataBillingContract_accountId_idx" ON "NoroDataBillingContract"("accountId");
CREATE TABLE IF NOT EXISTS "NoroDataBillingReceipt" (
  "id" TEXT PRIMARY KEY,
  "contractId" TEXT NOT NULL REFERENCES "NoroDataBillingContract"("id"),
  "outcome" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
