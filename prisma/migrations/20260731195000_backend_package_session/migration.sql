-- CreateTable
CREATE TABLE "BackendPackageSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "domainModelId" TEXT,
    "domainModelVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BackendPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "BackendPackageSession_projectId_version_key" ON "BackendPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "BackendPackageSession_projectId_status_idx" ON "BackendPackageSession"("projectId", "status");
