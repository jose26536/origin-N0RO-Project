-- AlterTable
-- CreateTable
CREATE TABLE "UniversalArtifactSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "productGenerationSessionId" TEXT,
    "productGenerationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UniversalArtifactSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "UniversalArtifactSession_projectId_version_key" ON "UniversalArtifactSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "UniversalArtifactSession_projectId_status_idx" ON "UniversalArtifactSession"("projectId", "status");
