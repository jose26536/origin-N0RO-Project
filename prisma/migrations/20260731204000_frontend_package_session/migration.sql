-- CreateTable
CREATE TABLE "FrontendPackageSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "backendPackageId" TEXT,
    "backendPackageVersion" INTEGER,
    "databasePackageId" TEXT,
    "databasePackageVersion" INTEGER,
    "apiPackageId" TEXT,
    "apiPackageVersion" INTEGER,
    "domainModelId" TEXT,
    "domainModelVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "FrontendPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "FrontendPackageSession_projectId_version_key" ON "FrontendPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "FrontendPackageSession_projectId_status_idx" ON "FrontendPackageSession"("projectId", "status");
