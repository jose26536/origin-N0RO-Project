-- Product preference + intelligence plan on the shared NORO account.
ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "preferredProduct" TEXT;
ALTER TABLE "NoroDataAccount" ADD COLUMN IF NOT EXISTS "intelligencePlan" TEXT NOT NULL DEFAULT 'trial';

-- Leads saved lists (NORO-native; not a CRM).
CREATE TABLE IF NOT EXISTS "NoroDataSavedList" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataSavedList_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataSavedList_accountId_idx" ON "NoroDataSavedList"("accountId");

CREATE TABLE IF NOT EXISTS "NoroDataSavedListItem" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoroDataSavedListItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NoroDataSavedListItem_listId_idx" ON "NoroDataSavedListItem"("listId");
