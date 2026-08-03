-- CreateTable
CREATE TABLE "DatabasePackageSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "backendPackageId" TEXT,
    "backendPackageVersion" INTEGER,
    "domainModelId" TEXT,
    "domainModelVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DatabasePackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "DatabasePackageSession_projectId_version_key" ON "DatabasePackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "DatabasePackageSession_projectId_status_idx" ON "DatabasePackageSession"("projectId", "status");
