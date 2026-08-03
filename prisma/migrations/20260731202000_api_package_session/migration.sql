-- CreateTable
CREATE TABLE "ApiPackageSession" (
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
    "domainModelId" TEXT,
    "domainModelVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ApiPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiPackageSession_projectId_version_key" ON "ApiPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ApiPackageSession_projectId_status_idx" ON "ApiPackageSession"("projectId", "status");
