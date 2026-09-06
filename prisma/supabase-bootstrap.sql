-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "authMethod" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "userId" TEXT,
    "startupName" TEXT,
    "ideaDescription" TEXT,
    "customers" TEXT,
    "problem" TEXT,
    "platform" TEXT,
    "needsAuth" BOOLEAN,
    "payments" TEXT,
    "needsAdmin" BOOLEAN,
    "needsFileUpload" BOOLEAN,
    "aiFeatures" TEXT,
    "integrations" TEXT,
    "launchDate" TEXT,
    "budget" DOUBLE PRECISION,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "analysisStage" TEXT,
    "completedAt" TIMESTAMP(3),
    "blueprintReadyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductPreviewSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductPreviewSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntelligenceReport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "healthStatus" TEXT NOT NULL,
    "validationStatus" TEXT NOT NULL,
    "confidenceScore" DOUBLE PRECISION NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastValidatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntelligenceReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngineeringDecisionSet" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "blueprintVersion" TEXT NOT NULL,
    "intelligenceVersion" TEXT NOT NULL,
    "arbitrationJson" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngineeringDecisionSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngineeringDecision" (
    "id" TEXT NOT NULL,
    "decisionSetId" TEXT NOT NULL,
    "architectId" TEXT NOT NULL,
    "architect" TEXT NOT NULL,
    "decision" TEXT,
    "optionsConsidered" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "blueprintVersion" TEXT NOT NULL,
    "intelligenceVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "supersedesId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngineeringDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequirementsPackage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "blueprintVersion" TEXT NOT NULL,
    "intelligenceVersion" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RequirementsPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UseCasesPackage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "requirementsPackageId" TEXT NOT NULL,
    "requirementsPackageVersion" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UseCasesPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DomainModelPackage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "requirementsPackageId" TEXT NOT NULL,
    "requirementsPackageVersion" INTEGER NOT NULL,
    "useCasesPackageId" TEXT NOT NULL,
    "useCasesPackageVersion" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DomainModelPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngineeringSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "domainModelPackageId" TEXT NOT NULL,
    "domainModelVersion" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngineeringSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildPlannerSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "engineeringSessionId" TEXT NOT NULL,
    "engineeringSessionVersion" INTEGER NOT NULL,
    "ctoReviewId" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuildPlannerSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductGenerationSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "buildPlanId" TEXT NOT NULL,
    "buildPlanVersion" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductGenerationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversalArtifactSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "productGenerationSessionId" TEXT,
    "productGenerationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UniversalArtifactSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackendPackageSession" (
    "id" TEXT NOT NULL,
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
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BackendPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DatabasePackageSession" (
    "id" TEXT NOT NULL,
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
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DatabasePackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiPackageSession" (
    "id" TEXT NOT NULL,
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
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FrontendPackageSession" (
    "id" TEXT NOT NULL,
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
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FrontendPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaPackageSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "frontendPackageId" TEXT,
    "frontendPackageVersion" INTEGER,
    "apiPackageId" TEXT,
    "apiPackageVersion" INTEGER,
    "backendPackageId" TEXT,
    "backendPackageVersion" INTEGER,
    "domainModelId" TEXT,
    "domainModelVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QaPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectAssemblySession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectAssemblySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CursorPackageSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CursorPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackageOrchestratorSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PackageOrchestratorSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaudePackageSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClaudePackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GithubPackageSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GithubPackageSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ControlCenterSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ControlCenterSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeMemoryStore" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeMemoryStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeGraphSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "memoryVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeGraphSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionOsSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExecutionOsSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerTrustStore" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerTrustStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionSandboxSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "trustVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExecutionSandboxSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildAgentSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "buildPlanId" TEXT,
    "buildPlanVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuildAgentSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuildCheckpoint" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "moduleName" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "validation" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuildCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModuleExecution" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModuleExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerAssignment" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "workerId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "moduleName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "parallelGroup" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkerAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiFactorySession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "cursorPackageId" TEXT,
    "cursorPackageVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiFactorySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImplementationFactorySession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImplementationFactorySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionFactorySession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "uagSessionId" TEXT,
    "uagSessionVersion" INTEGER,
    "projectSpecificationId" TEXT,
    "projectSpecificationVersion" INTEGER,
    "implementationFactoryId" TEXT,
    "implementationFactoryVersion" INTEGER,
    "payload" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionFactorySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessAnalysis" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "businessSummary" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "solution" TEXT NOT NULL,
    "targetCustomers" TEXT NOT NULL,
    "marketOpportunity" TEXT NOT NULL,
    "businessModel" TEXT NOT NULL,
    "risks" TEXT NOT NULL,
    "recommendations" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechnicalAnalysis" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "recommendedFeatures" TEXT NOT NULL,
    "userRoles" TEXT NOT NULL,
    "platformStrategy" TEXT NOT NULL,
    "complexityAssessment" TEXT NOT NULL,
    "integrationNeeds" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TechnicalAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Architecture" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "applicationPages" TEXT NOT NULL,
    "navigationStructure" TEXT NOT NULL,
    "uxRecommendations" TEXT NOT NULL,
    "technicalStack" TEXT NOT NULL,
    "frontendStack" TEXT NOT NULL,
    "backendStack" TEXT NOT NULL,
    "authentication" TEXT NOT NULL,
    "payments" TEXT NOT NULL,
    "storage" TEXT NOT NULL,
    "notifications" TEXT NOT NULL,
    "folderStructure" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Architecture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DatabaseDesign" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "tables" TEXT NOT NULL,
    "relationships" TEXT NOT NULL,
    "indexingNotes" TEXT NOT NULL,
    "dataRules" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DatabaseDesign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiDesign" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "endpoints" TEXT NOT NULL,
    "authModel" TEXT NOT NULL,
    "versioning" TEXT NOT NULL,
    "errorStrategy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiDesign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Roadmap" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "phases" TEXT NOT NULL,
    "estimatedTimeline" TEXT NOT NULL,
    "recommendedTeam" TEXT NOT NULL,
    "milestones" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Roadmap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pricing" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "estimatedFixedPrice" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "priceBreakdown" TEXT NOT NULL,
    "assumptions" TEXT NOT NULL,
    "exclusions" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proposal" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "publicToken" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "customerEmail" TEXT,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "sentAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalVersion" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "changeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposalVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalSection" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProposalSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalPricing" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "featureCount" INTEGER NOT NULL,
    "complexityScore" DOUBLE PRECISION NOT NULL,
    "integrationCount" INTEGER NOT NULL,
    "aiModuleCount" INTEGER NOT NULL,
    "platformCount" INTEGER NOT NULL,
    "timelineFactor" DOUBLE PRECISION NOT NULL,
    "riskLevel" TEXT NOT NULL,
    "breakdown" TEXT NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "taxRate" DOUBLE PRECISION NOT NULL,
    "taxAmount" DOUBLE PRECISION NOT NULL,
    "depositPercent" DOUBLE PRECISION NOT NULL,
    "depositAmount" DOUBLE PRECISION NOT NULL,
    "remainingBalance" DOUBLE PRECISION NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProposalPricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalStatusHistory" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "note" TEXT,
    "actor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposalStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'deposit',
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "readyForCheckout" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "ProductPreviewSession_projectId_status_idx" ON "ProductPreviewSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProductPreviewSession_projectId_version_key" ON "ProductPreviewSession"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "IntelligenceReport_projectId_key" ON "IntelligenceReport"("projectId");

-- CreateIndex
CREATE INDEX "EngineeringDecisionSet_projectId_status_idx" ON "EngineeringDecisionSet"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EngineeringDecisionSet_projectId_version_key" ON "EngineeringDecisionSet"("projectId", "version");

-- CreateIndex
CREATE INDEX "EngineeringDecision_decisionSetId_architectId_idx" ON "EngineeringDecision"("decisionSetId", "architectId");

-- CreateIndex
CREATE INDEX "RequirementsPackage_projectId_status_idx" ON "RequirementsPackage"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RequirementsPackage_projectId_version_key" ON "RequirementsPackage"("projectId", "version");

-- CreateIndex
CREATE INDEX "UseCasesPackage_projectId_status_idx" ON "UseCasesPackage"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UseCasesPackage_projectId_version_key" ON "UseCasesPackage"("projectId", "version");

-- CreateIndex
CREATE INDEX "DomainModelPackage_projectId_status_idx" ON "DomainModelPackage"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DomainModelPackage_projectId_version_key" ON "DomainModelPackage"("projectId", "version");

-- CreateIndex
CREATE INDEX "EngineeringSession_projectId_status_idx" ON "EngineeringSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EngineeringSession_projectId_version_key" ON "EngineeringSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "BuildPlannerSession_projectId_status_idx" ON "BuildPlannerSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BuildPlannerSession_projectId_version_key" ON "BuildPlannerSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ProductGenerationSession_projectId_status_idx" ON "ProductGenerationSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProductGenerationSession_projectId_version_key" ON "ProductGenerationSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "UniversalArtifactSession_projectId_status_idx" ON "UniversalArtifactSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UniversalArtifactSession_projectId_version_key" ON "UniversalArtifactSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "BackendPackageSession_projectId_status_idx" ON "BackendPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BackendPackageSession_projectId_version_key" ON "BackendPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "DatabasePackageSession_projectId_status_idx" ON "DatabasePackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DatabasePackageSession_projectId_version_key" ON "DatabasePackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ApiPackageSession_projectId_status_idx" ON "ApiPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ApiPackageSession_projectId_version_key" ON "ApiPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "FrontendPackageSession_projectId_status_idx" ON "FrontendPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FrontendPackageSession_projectId_version_key" ON "FrontendPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "QaPackageSession_projectId_status_idx" ON "QaPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "QaPackageSession_projectId_version_key" ON "QaPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ProjectAssemblySession_projectId_status_idx" ON "ProjectAssemblySession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectAssemblySession_projectId_version_key" ON "ProjectAssemblySession"("projectId", "version");

-- CreateIndex
CREATE INDEX "CursorPackageSession_projectId_status_idx" ON "CursorPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CursorPackageSession_projectId_version_key" ON "CursorPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "PackageOrchestratorSession_projectId_status_idx" ON "PackageOrchestratorSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PackageOrchestratorSession_projectId_version_key" ON "PackageOrchestratorSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ClaudePackageSession_projectId_status_idx" ON "ClaudePackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ClaudePackageSession_projectId_version_key" ON "ClaudePackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "GithubPackageSession_projectId_status_idx" ON "GithubPackageSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GithubPackageSession_projectId_version_key" ON "GithubPackageSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ControlCenterSession_projectId_status_idx" ON "ControlCenterSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ControlCenterSession_projectId_version_key" ON "ControlCenterSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "KnowledgeGraphSession_projectId_status_idx" ON "KnowledgeGraphSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeGraphSession_projectId_version_key" ON "KnowledgeGraphSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ExecutionOsSession_projectId_status_idx" ON "ExecutionOsSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionOsSession_projectId_version_key" ON "ExecutionOsSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ExecutionSandboxSession_projectId_status_idx" ON "ExecutionSandboxSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionSandboxSession_projectId_version_key" ON "ExecutionSandboxSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "BuildAgentSession_projectId_status_idx" ON "BuildAgentSession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BuildAgentSession_projectId_version_key" ON "BuildAgentSession"("projectId", "version");

-- CreateIndex
CREATE INDEX "BuildCheckpoint_sessionId_idx" ON "BuildCheckpoint"("sessionId");

-- CreateIndex
CREATE INDEX "BuildCheckpoint_projectId_moduleId_idx" ON "BuildCheckpoint"("projectId", "moduleId");

-- CreateIndex
CREATE INDEX "ModuleExecution_sessionId_idx" ON "ModuleExecution"("sessionId");

-- CreateIndex
CREATE INDEX "ModuleExecution_projectId_moduleId_idx" ON "ModuleExecution"("projectId", "moduleId");

-- CreateIndex
CREATE INDEX "WorkerAssignment_sessionId_idx" ON "WorkerAssignment"("sessionId");

-- CreateIndex
CREATE INDEX "WorkerAssignment_projectId_workerId_idx" ON "WorkerAssignment"("projectId", "workerId");

-- CreateIndex
CREATE INDEX "AiFactorySession_projectId_status_idx" ON "AiFactorySession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AiFactorySession_projectId_version_key" ON "AiFactorySession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ImplementationFactorySession_projectId_status_idx" ON "ImplementationFactorySession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ImplementationFactorySession_projectId_version_key" ON "ImplementationFactorySession"("projectId", "version");

-- CreateIndex
CREATE INDEX "ProductionFactorySession_projectId_status_idx" ON "ProductionFactorySession"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionFactorySession_projectId_version_key" ON "ProductionFactorySession"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessAnalysis_projectId_key" ON "BusinessAnalysis"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "TechnicalAnalysis_projectId_key" ON "TechnicalAnalysis"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Architecture_projectId_key" ON "Architecture"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "DatabaseDesign_projectId_key" ON "DatabaseDesign"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "ApiDesign_projectId_key" ON "ApiDesign"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Roadmap_projectId_key" ON "Roadmap"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Pricing_projectId_key" ON "Pricing"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_publicToken_key" ON "Proposal"("publicToken");

-- CreateIndex
CREATE INDEX "Proposal_projectId_idx" ON "Proposal"("projectId");

-- CreateIndex
CREATE INDEX "Proposal_status_idx" ON "Proposal"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ProposalVersion_proposalId_versionNumber_key" ON "ProposalVersion"("proposalId", "versionNumber");

-- CreateIndex
CREATE INDEX "ProposalSection_versionId_sortOrder_idx" ON "ProposalSection"("versionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProposalSection_versionId_key_key" ON "ProposalSection"("versionId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ProposalPricing_versionId_key" ON "ProposalPricing"("versionId");

-- CreateIndex
CREATE INDEX "ProposalStatusHistory_proposalId_createdAt_idx" ON "ProposalStatusHistory"("proposalId", "createdAt");

-- CreateIndex
CREATE INDEX "Invoice_proposalId_idx" ON "Invoice"("proposalId");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPreviewSession" ADD CONSTRAINT "ProductPreviewSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceReport" ADD CONSTRAINT "IntelligenceReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineeringDecisionSet" ADD CONSTRAINT "EngineeringDecisionSet_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineeringDecision" ADD CONSTRAINT "EngineeringDecision_decisionSetId_fkey" FOREIGN KEY ("decisionSetId") REFERENCES "EngineeringDecisionSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequirementsPackage" ADD CONSTRAINT "RequirementsPackage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UseCasesPackage" ADD CONSTRAINT "UseCasesPackage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DomainModelPackage" ADD CONSTRAINT "DomainModelPackage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineeringSession" ADD CONSTRAINT "EngineeringSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildPlannerSession" ADD CONSTRAINT "BuildPlannerSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductGenerationSession" ADD CONSTRAINT "ProductGenerationSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversalArtifactSession" ADD CONSTRAINT "UniversalArtifactSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackendPackageSession" ADD CONSTRAINT "BackendPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DatabasePackageSession" ADD CONSTRAINT "DatabasePackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiPackageSession" ADD CONSTRAINT "ApiPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FrontendPackageSession" ADD CONSTRAINT "FrontendPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaPackageSession" ADD CONSTRAINT "QaPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAssemblySession" ADD CONSTRAINT "ProjectAssemblySession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CursorPackageSession" ADD CONSTRAINT "CursorPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageOrchestratorSession" ADD CONSTRAINT "PackageOrchestratorSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaudePackageSession" ADD CONSTRAINT "ClaudePackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GithubPackageSession" ADD CONSTRAINT "GithubPackageSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ControlCenterSession" ADD CONSTRAINT "ControlCenterSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeGraphSession" ADD CONSTRAINT "KnowledgeGraphSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionOsSession" ADD CONSTRAINT "ExecutionOsSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionSandboxSession" ADD CONSTRAINT "ExecutionSandboxSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildAgentSession" ADD CONSTRAINT "BuildAgentSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuildCheckpoint" ADD CONSTRAINT "BuildCheckpoint_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "BuildAgentSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModuleExecution" ADD CONSTRAINT "ModuleExecution_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "BuildAgentSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerAssignment" ADD CONSTRAINT "WorkerAssignment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "BuildAgentSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiFactorySession" ADD CONSTRAINT "AiFactorySession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImplementationFactorySession" ADD CONSTRAINT "ImplementationFactorySession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionFactorySession" ADD CONSTRAINT "ProductionFactorySession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessAnalysis" ADD CONSTRAINT "BusinessAnalysis_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechnicalAnalysis" ADD CONSTRAINT "TechnicalAnalysis_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Architecture" ADD CONSTRAINT "Architecture_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DatabaseDesign" ADD CONSTRAINT "DatabaseDesign_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiDesign" ADD CONSTRAINT "ApiDesign_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pricing" ADD CONSTRAINT "Pricing_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalVersion" ADD CONSTRAINT "ProposalVersion_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalSection" ADD CONSTRAINT "ProposalSection_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ProposalVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalPricing" ADD CONSTRAINT "ProposalPricing_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ProposalVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalStatusHistory" ADD CONSTRAINT "ProposalStatusHistory_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- NORO Data (sandbox persistence contract; runtime currently uses in-memory store)

CREATE TABLE "NoroDataAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'sandbox',
    "creditBalance" INTEGER NOT NULL DEFAULT 0,
    "killSwitch" BOOLEAN NOT NULL DEFAULT false,
    "expansionFlag" TEXT,
    "paidCentsLifetime" INTEGER NOT NULL DEFAULT 0,
    "external" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NoroDataAccount_email_key" ON "NoroDataAccount"("email");

CREATE TABLE "NoroDataApiKey" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataApiKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NoroDataApiKey_hash_key" ON "NoroDataApiKey"("hash");
CREATE INDEX "NoroDataApiKey_accountId_idx" ON "NoroDataApiKey"("accountId");

CREATE TABLE "NoroDataLedger" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "endpoint" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataLedger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NoroDataLedger_accountId_createdAt_idx" ON "NoroDataLedger"("accountId", "createdAt");

CREATE TABLE "NoroDataUsage" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "cogsUsd" DOUBLE PRECISION NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "cacheHit" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataUsage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NoroDataUsage_accountId_createdAt_idx" ON "NoroDataUsage"("accountId", "createdAt");
CREATE INDEX "NoroDataUsage_endpoint_createdAt_idx" ON "NoroDataUsage"("endpoint", "createdAt");

CREATE TABLE "NoroDataTicket" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "reply" TEXT,
    "firstResponseAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoroDataTicket_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NoroDataTicket_accountId_createdAt_idx" ON "NoroDataTicket"("accountId", "createdAt");

CREATE TABLE "NoroDataKillSwitch" (
    "id" TEXT NOT NULL,
    "on" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NoroDataKillSwitch_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "NoroDataApiKey" ADD CONSTRAINT "NoroDataApiKey_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoroDataLedger" ADD CONSTRAINT "NoroDataLedger_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoroDataUsage" ADD CONSTRAINT "NoroDataUsage_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoroDataTicket" ADD CONSTRAINT "NoroDataTicket_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "NoroDataAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

