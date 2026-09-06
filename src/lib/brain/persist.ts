import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/auth/guards";
import type {
  ApiDesignOutput,
  ArchitectureOutput,
  BusinessAnalysisOutput,
  DatabaseDesignOutput,
  PricingOutput,
  ProductPlanningOutput,
  RoadmapOutput,
  TechnicalAnalysisOutput,
} from "./types";

function encode<T>(value: T): string {
  return JSON.stringify(value);
}

function decode<T>(value: string): T {
  return JSON.parse(value) as T;
}

export async function saveBusinessAnalysis(
  projectId: string,
  data: BusinessAnalysisOutput,
) {
  await prisma.businessAnalysis.upsert({
    where: { projectId },
    create: {
      projectId,
      businessSummary: data.businessSummary,
      problem: data.problem,
      solution: data.solution,
      targetCustomers: encode(data.targetCustomers),
      marketOpportunity: data.marketOpportunity,
      businessModel: data.businessModel,
      risks: encode(data.risks),
      recommendations: encode(data.recommendations),
    },
    update: {
      businessSummary: data.businessSummary,
      problem: data.problem,
      solution: data.solution,
      targetCustomers: encode(data.targetCustomers),
      marketOpportunity: data.marketOpportunity,
      businessModel: data.businessModel,
      risks: encode(data.risks),
      recommendations: encode(data.recommendations),
    },
  });
}

export async function saveTechnicalAnalysis(
  projectId: string,
  data: TechnicalAnalysisOutput,
) {
  await prisma.technicalAnalysis.upsert({
    where: { projectId },
    create: {
      projectId,
      recommendedFeatures: encode(data.recommendedFeatures),
      userRoles: encode(data.userRoles),
      platformStrategy: data.platformStrategy,
      complexityAssessment: data.complexityAssessment,
      integrationNeeds: encode(data.integrationNeeds),
    },
    update: {
      recommendedFeatures: encode(data.recommendedFeatures),
      userRoles: encode(data.userRoles),
      platformStrategy: data.platformStrategy,
      complexityAssessment: data.complexityAssessment,
      integrationNeeds: encode(data.integrationNeeds),
    },
  });
}

export async function saveArchitecture(
  projectId: string,
  product: ProductPlanningOutput,
  architecture: ArchitectureOutput,
) {
  await prisma.architecture.upsert({
    where: { projectId },
    create: {
      projectId,
      applicationPages: encode(product.applicationPages),
      navigationStructure: encode(product.navigationStructure),
      uxRecommendations: encode(product.uxRecommendations),
      technicalStack: encode(architecture.technicalStack),
      frontendStack: encode(architecture.frontendStack),
      backendStack: encode(architecture.backendStack),
      authentication: architecture.authentication,
      payments: architecture.payments,
      storage: architecture.storage,
      notifications: architecture.notifications,
      folderStructure: encode(architecture.folderStructure),
    },
    update: {
      applicationPages: encode(product.applicationPages),
      navigationStructure: encode(product.navigationStructure),
      uxRecommendations: encode(product.uxRecommendations),
      technicalStack: encode(architecture.technicalStack),
      frontendStack: encode(architecture.frontendStack),
      backendStack: encode(architecture.backendStack),
      authentication: architecture.authentication,
      payments: architecture.payments,
      storage: architecture.storage,
      notifications: architecture.notifications,
      folderStructure: encode(architecture.folderStructure),
    },
  });
}

export async function saveDatabaseDesign(
  projectId: string,
  data: DatabaseDesignOutput,
) {
  await prisma.databaseDesign.upsert({
    where: { projectId },
    create: {
      projectId,
      tables: encode(data.tables),
      relationships: encode(data.relationships),
      indexingNotes: encode(data.indexingNotes),
      dataRules: encode(data.dataRules),
    },
    update: {
      tables: encode(data.tables),
      relationships: encode(data.relationships),
      indexingNotes: encode(data.indexingNotes),
      dataRules: encode(data.dataRules),
    },
  });
}

export async function saveApiDesign(projectId: string, data: ApiDesignOutput) {
  await prisma.apiDesign.upsert({
    where: { projectId },
    create: {
      projectId,
      endpoints: encode(data.endpoints),
      authModel: data.authModel,
      versioning: data.versioning,
      errorStrategy: data.errorStrategy,
    },
    update: {
      endpoints: encode(data.endpoints),
      authModel: data.authModel,
      versioning: data.versioning,
      errorStrategy: data.errorStrategy,
    },
  });
}

export async function saveRoadmap(projectId: string, data: RoadmapOutput) {
  await prisma.roadmap.upsert({
    where: { projectId },
    create: {
      projectId,
      phases: encode(data.phases),
      estimatedTimeline: data.estimatedTimeline,
      recommendedTeam: encode(data.recommendedTeam),
      milestones: encode(data.milestones),
    },
    update: {
      phases: encode(data.phases),
      estimatedTimeline: data.estimatedTimeline,
      recommendedTeam: encode(data.recommendedTeam),
      milestones: encode(data.milestones),
    },
  });
}

export async function savePricing(projectId: string, data: PricingOutput) {
  await prisma.pricing.upsert({
    where: { projectId },
    create: {
      projectId,
      estimatedFixedPrice: data.estimatedFixedPrice,
      currency: data.currency,
      priceBreakdown: encode(data.priceBreakdown),
      assumptions: encode(data.assumptions),
      exclusions: encode(data.exclusions),
    },
    update: {
      estimatedFixedPrice: data.estimatedFixedPrice,
      currency: data.currency,
      priceBreakdown: encode(data.priceBreakdown),
      assumptions: encode(data.assumptions),
      exclusions: encode(data.exclusions),
    },
  });
}

export async function loadBlueprint(projectId: string) {
  await requireProjectAccess(projectId);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      businessAnalysis: true,
      technicalAnalysis: true,
      architecture: true,
      databaseDesign: true,
      apiDesign: true,
      roadmap: true,
      pricing: true,
    },
  });

  if (!project) return null;

  const business = project.businessAnalysis
    ? {
        businessSummary: project.businessAnalysis.businessSummary,
        problem: project.businessAnalysis.problem,
        solution: project.businessAnalysis.solution,
        targetCustomers: decode<string[]>(
          project.businessAnalysis.targetCustomers,
        ),
        marketOpportunity: project.businessAnalysis.marketOpportunity,
        businessModel: project.businessAnalysis.businessModel,
        risks: decode<string[]>(project.businessAnalysis.risks),
        recommendations: decode<string[]>(
          project.businessAnalysis.recommendations,
        ),
      }
    : null;

  const technical = project.technicalAnalysis
    ? {
        recommendedFeatures: decode<TechnicalAnalysisOutput["recommendedFeatures"]>(
          project.technicalAnalysis.recommendedFeatures,
        ),
        userRoles: decode<TechnicalAnalysisOutput["userRoles"]>(
          project.technicalAnalysis.userRoles,
        ),
        platformStrategy: project.technicalAnalysis.platformStrategy,
        complexityAssessment: project.technicalAnalysis.complexityAssessment,
        integrationNeeds: decode<string[]>(
          project.technicalAnalysis.integrationNeeds,
        ),
      }
    : null;

  const product = project.architecture
    ? {
        applicationPages: decode<ProductPlanningOutput["applicationPages"]>(
          project.architecture.applicationPages,
        ),
        navigationStructure: decode<ProductPlanningOutput["navigationStructure"]>(
          project.architecture.navigationStructure,
        ),
        uxRecommendations: decode<string[]>(
          project.architecture.uxRecommendations,
        ),
      }
    : null;

  const architecture = project.architecture
    ? {
        technicalStack: decode<string[]>(project.architecture.technicalStack),
        frontendStack: decode<string[]>(project.architecture.frontendStack),
        backendStack: decode<string[]>(project.architecture.backendStack),
        authentication: project.architecture.authentication,
        payments: project.architecture.payments,
        storage: project.architecture.storage,
        notifications: project.architecture.notifications,
        folderStructure: decode<string[]>(project.architecture.folderStructure),
      }
    : null;

  const database = project.databaseDesign
    ? {
        tables: decode<DatabaseDesignOutput["tables"]>(
          project.databaseDesign.tables,
        ),
        relationships: decode<DatabaseDesignOutput["relationships"]>(
          project.databaseDesign.relationships,
        ),
        indexingNotes: decode<string[]>(project.databaseDesign.indexingNotes),
        dataRules: decode<string[]>(project.databaseDesign.dataRules),
      }
    : null;

  const api = project.apiDesign
    ? {
        endpoints: decode<ApiDesignOutput["endpoints"]>(
          project.apiDesign.endpoints,
        ),
        authModel: project.apiDesign.authModel,
        versioning: project.apiDesign.versioning,
        errorStrategy: project.apiDesign.errorStrategy,
      }
    : null;

  const roadmap = project.roadmap
    ? {
        phases: decode<RoadmapOutput["phases"]>(project.roadmap.phases),
        estimatedTimeline: project.roadmap.estimatedTimeline,
        recommendedTeam: decode<RoadmapOutput["recommendedTeam"]>(
          project.roadmap.recommendedTeam,
        ),
        milestones: decode<string[]>(project.roadmap.milestones),
      }
    : null;

  const pricing = project.pricing
    ? {
        estimatedFixedPrice: project.pricing.estimatedFixedPrice,
        currency: "USD" as const,
        priceBreakdown: decode<PricingOutput["priceBreakdown"]>(
          project.pricing.priceBreakdown,
        ),
        assumptions: decode<string[]>(project.pricing.assumptions),
        exclusions: decode<string[]>(project.pricing.exclusions),
      }
    : null;

  return {
    projectId: project.id,
    startupName: project.startupName || "Untitled Startup",
    status: project.status,
    business,
    technical,
    product,
    architecture,
    database,
    api,
    roadmap,
    pricing,
  };
}
