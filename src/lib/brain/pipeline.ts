import { prisma } from "@/lib/db";
import {
  runApiArchitect,
  runArchitectureDesigner,
  runBusinessAnalyst,
  runDatabaseArchitect,
  runPricingAgent,
  runRoadmapAgent,
  runTechnicalArchitect,
  runUxPlanner,
} from "./agents";
import { toInterviewContext } from "./interview-context";
import {
  saveApiDesign,
  saveArchitecture,
  saveBusinessAnalysis,
  saveDatabaseDesign,
  savePricing,
  saveRoadmap,
  saveTechnicalAnalysis,
} from "./persist";
import type { AnalysisStageId } from "./types";

const running = new Set<string>();

async function setStage(projectId: string, stage: AnalysisStageId | "complete") {
  await prisma.project.update({
    where: { id: projectId },
    data: {
      analysisStage: stage,
      status: stage === "complete" ? "blueprint_ready" : "analysing",
      ...(stage === "complete" ? { blueprintReadyAt: new Date() } : {}),
    },
  });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runBrainPipeline(projectId: string): Promise<void> {
  if (running.has(projectId)) return;
  running.add(projectId);

  try {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new Error("Project not found.");
    }

    if (project.status === "blueprint_ready") {
      return;
    }

    const ctx = toInterviewContext(project);

    await setStage(projectId, "business");
    await delay(700);
    const business = await runBusinessAnalyst(ctx);
    await saveBusinessAnalysis(projectId, business);

    await setStage(projectId, "technical");
    await delay(650);
    const technical = await runTechnicalArchitect(ctx, business);
    await saveTechnicalAnalysis(projectId, technical);

    await setStage(projectId, "product");
    await delay(650);
    const product = await runUxPlanner(ctx, technical);

    await setStage(projectId, "architecture");
    await delay(700);
    const architecture = await runArchitectureDesigner(ctx, technical, product);
    await saveArchitecture(projectId, product, architecture);

    await setStage(projectId, "database");
    await delay(650);
    const database = await runDatabaseArchitect(ctx, technical, architecture);
    await saveDatabaseDesign(projectId, database);

    await setStage(projectId, "api");
    await delay(650);
    const api = await runApiArchitect(ctx, database, architecture);
    await saveApiDesign(projectId, api);

    await setStage(projectId, "roadmap");
    await delay(650);
    const roadmap = await runRoadmapAgent(ctx, technical, architecture);
    await saveRoadmap(projectId, roadmap);

    await setStage(projectId, "pricing");
    await delay(700);
    const pricing = await runPricingAgent(ctx, technical, roadmap);
    await savePricing(projectId, pricing);

    await setStage(projectId, "complete");
  } finally {
    running.delete(projectId);
  }
}
