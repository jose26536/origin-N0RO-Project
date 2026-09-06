"use server";

import { prisma } from "@/lib/db";
import { loadBlueprint } from "@/lib/brain/persist";
import { runBrainPipeline } from "@/lib/brain/pipeline";
import { logRequest } from "@/lib/obs/log";
import { requireProjectAccess } from "@/lib/auth/guards";
import {
  ANALYSIS_STAGES,
  type AnalysisStageId,
  type AnalysisStatus,
  type BlueprintPayload,
} from "@/lib/brain/types";

function stageIndex(stage: string | null): number {
  if (!stage || stage === "complete") {
    return ANALYSIS_STAGES.length;
  }
  const idx = ANALYSIS_STAGES.findIndex((s) => s.id === stage);
  return idx >= 0 ? idx : 0;
}

export async function startBrainAnalysis(
  projectId: string,
): Promise<AnalysisStatus> {
  await requireProjectAccess(projectId);
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    throw new Error("Project not found.");
  }

  if (project.status === "blueprint_ready") {
    return {
      projectId,
      status: project.status,
      stage: "complete",
      stageIndex: ANALYSIS_STAGES.length,
      totalStages: ANALYSIS_STAGES.length,
      ready: true,
    };
  }

  if (project.status !== "analysing" && project.status !== "draft") {
    // Allow analysing kickoff after interview completion
  }

  await prisma.project.update({
    where: { id: projectId },
    data: {
      status: "analysing",
      analysisStage: project.analysisStage ?? "business",
    },
  });

  // Fire and forget — client polls status
  void runBrainPipeline(projectId).catch(async (error) => {
    logRequest({
      requestId: crypto.randomUUID(),
      action: "brain.pipeline",
      path: "/start",
      error,
    });
    await prisma.project.update({
      where: { id: projectId },
      data: { analysisStage: "business", status: "analysing" },
    });
  });

  return getAnalysisStatus(projectId);
}

export async function getAnalysisStatus(
  projectId: string,
): Promise<AnalysisStatus> {
  await requireProjectAccess(projectId);
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    throw new Error("Project not found.");
  }

  const ready = project.status === "blueprint_ready";
  const stage = ready
    ? ("complete" as const)
    : ((project.analysisStage as AnalysisStageId | null) ?? "business");

  return {
    projectId,
    status: project.status,
    stage,
    stageIndex: stageIndex(ready ? "complete" : project.analysisStage),
    totalStages: ANALYSIS_STAGES.length,
    ready,
  };
}

export async function getBlueprint(
  projectId: string,
): Promise<BlueprintPayload | null> {
  return loadBlueprint(projectId);
}
