import { runStructuredAgent } from "../llm";
import {
  synthesizeArchitecture,
  synthesizeBusiness,
  synthesizeDatabase,
  synthesizeApi,
  synthesizePricing,
  synthesizeProduct,
  synthesizeRoadmap,
  synthesizeTechnical,
} from "../synthesize";
import {
  apiDesignSchema,
  architectureSchema,
  businessAnalysisSchema,
  databaseDesignSchema,
  pricingSchema,
  productPlanningSchema,
  roadmapSchema,
  technicalAnalysisSchema,
  type ApiDesignOutput,
  type ArchitectureOutput,
  type BusinessAnalysisOutput,
  type DatabaseDesignOutput,
  type InterviewContext,
  type PricingOutput,
  type ProductPlanningOutput,
  type RoadmapOutput,
  type TechnicalAnalysisOutput,
} from "../types";

function contextBlock(ctx: InterviewContext): string {
  return JSON.stringify(ctx, null, 2);
}

export async function runBusinessAnalyst(
  ctx: InterviewContext,
): Promise<BusinessAnalysisOutput> {
  return runStructuredAgent({
    agentName: "Business Analyst Agent",
    system:
      "Produce a crisp venture-grade business analysis for a startup software build.",
    user: `Interview context:\n${contextBlock(ctx)}\n\nReturn JSON with keys: businessSummary, problem, solution, targetCustomers (string[]), marketOpportunity, businessModel, risks (string[]), recommendations (string[]).`,
    schema: businessAnalysisSchema,
    fallback: () => synthesizeBusiness(ctx),
  });
}

export async function runTechnicalArchitect(
  ctx: InterviewContext,
  business: BusinessAnalysisOutput,
): Promise<TechnicalAnalysisOutput> {
  return runStructuredAgent({
    agentName: "Technical Architect Agent",
    system:
      "Translate business intent into product features, roles, and technical complexity.",
    user: `Interview:\n${contextBlock(ctx)}\n\nBusiness analysis:\n${JSON.stringify(business)}\n\nReturn JSON with keys: recommendedFeatures ({name, priority:P0|P1|P2, description}[]), userRoles ({role, permissions:string[]}[]), platformStrategy, complexityAssessment, integrationNeeds (string[]).`,
    schema: technicalAnalysisSchema,
    fallback: () => synthesizeTechnical(ctx),
  });
}

export async function runUxPlanner(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
): Promise<ProductPlanningOutput> {
  return runStructuredAgent({
    agentName: "UX Planner Agent",
    system:
      "Design application pages, navigation, and UX guidance for a premium product.",
    user: `Interview:\n${contextBlock(ctx)}\n\nTechnical analysis:\n${JSON.stringify(technical)}\n\nReturn JSON with keys: applicationPages ({name, purpose, primaryActions:string[]}[]), navigationStructure ({label, children?:string[]}[]), uxRecommendations (string[]).`,
    schema: productPlanningSchema,
    fallback: () => synthesizeProduct(ctx, technical),
  });
}

export async function runArchitectureDesigner(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  product: ProductPlanningOutput,
): Promise<ArchitectureOutput> {
  return runStructuredAgent({
    agentName: "Architecture Design Agent",
    system:
      "Specify the production technical architecture for building this product.",
    user: `Interview:\n${contextBlock(ctx)}\n\nTechnical:\n${JSON.stringify(technical)}\n\nProduct/UX:\n${JSON.stringify(product)}\n\nReturn JSON with keys: technicalStack (string[]), frontendStack (string[]), backendStack (string[]), authentication, payments, storage, notifications, folderStructure (string[]).`,
    schema: architectureSchema,
    fallback: () => synthesizeArchitecture(ctx, technical, product),
  });
}

export async function runDatabaseArchitect(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  architecture: ArchitectureOutput,
): Promise<DatabaseDesignOutput> {
  return runStructuredAgent({
    agentName: "Database Architect Agent",
    system: "Design a normalized, production-ready database model.",
    user: `Interview:\n${contextBlock(ctx)}\n\nTechnical:\n${JSON.stringify(technical)}\n\nArchitecture:\n${JSON.stringify(architecture)}\n\nReturn JSON with keys: tables ({name, purpose, columns:{name,type,notes?}[]}[]), relationships ({from,to,type,description}[]), indexingNotes (string[]), dataRules (string[]).`,
    schema: databaseDesignSchema,
    fallback: () => synthesizeDatabase(ctx, technical),
  });
}

export async function runApiArchitect(
  ctx: InterviewContext,
  database: DatabaseDesignOutput,
  architecture: ArchitectureOutput,
): Promise<ApiDesignOutput> {
  return runStructuredAgent({
    agentName: "API Architect Agent",
    system: "Design a clean versioned HTTP API contract.",
    user: `Interview:\n${contextBlock(ctx)}\n\nDatabase:\n${JSON.stringify(database)}\n\nArchitecture:\n${JSON.stringify(architecture)}\n\nReturn JSON with keys: endpoints ({method:GET|POST|PATCH|PUT|DELETE, path, description, auth:boolean}[]), authModel, versioning, errorStrategy.`,
    schema: apiDesignSchema,
    fallback: () => synthesizeApi(ctx),
  });
}

export async function runRoadmapAgent(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  architecture: ArchitectureOutput,
): Promise<RoadmapOutput> {
  return runStructuredAgent({
    agentName: "Roadmap Agent",
    system: "Create a realistic delivery roadmap and team plan.",
    user: `Interview:\n${contextBlock(ctx)}\n\nTechnical:\n${JSON.stringify(technical)}\n\nArchitecture:\n${JSON.stringify(architecture)}\n\nReturn JSON with keys: phases ({name, durationWeeks, deliverables:string[]}[]), estimatedTimeline, recommendedTeam ({role, count, focus}[]), milestones (string[]).`,
    schema: roadmapSchema,
    fallback: () => synthesizeRoadmap(ctx, technical),
  });
}

export async function runPricingAgent(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  roadmap: RoadmapOutput,
): Promise<PricingOutput> {
  return runStructuredAgent({
    agentName: "Pricing Agent",
    system:
      "Produce a fixed-price software delivery estimate with transparent assumptions.",
    user: `Interview:\n${contextBlock(ctx)}\n\nTechnical:\n${JSON.stringify(technical)}\n\nRoadmap:\n${JSON.stringify(roadmap)}\n\nReturn JSON with keys: estimatedFixedPrice (number), currency ("USD"), priceBreakdown ({item, amount}[]), assumptions (string[]), exclusions (string[]).`,
    schema: pricingSchema,
    fallback: () => synthesizePricing(ctx, technical, roadmap),
  });
}
