"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { runIntelligence, type IntelligencePayload } from "@/lib/intelligence";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("intelligence", projectId);
  return loadBlueprintUnchecked(projectId);
}


export async function getIntelligence(
  projectId: string,
): Promise<IntelligencePayload | null> {
  await requireCustomerBrainMode("intelligence", projectId);
  const existing = await prisma.intelligenceReport.findUnique({
    where: { projectId },
  });
  if (existing) {
    try {
      return JSON.parse(existing.payload) as IntelligencePayload;
    } catch {
      // regenerate below
    }
  }
  return analyzeIntelligence(projectId);
}

export async function analyzeIntelligence(
  projectId: string,
  approvedSections: string[] = [],
): Promise<IntelligencePayload | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const previous = await prisma.intelligenceReport.findUnique({
    where: { projectId },
  });
  const version = (previous?.version ?? 0) + 1;

  const report = runIntelligence(blueprint, {
    approvedSections,
    version,
  });

  await prisma.intelligenceReport.upsert({
    where: { projectId },
    create: {
      projectId,
      payload: JSON.stringify(report),
      healthStatus: report.health.healthStatus,
      validationStatus: report.health.validationStatus,
      confidenceScore: report.health.confidenceScore,
      version,
      lastValidatedAt: new Date(report.health.lastValidation),
    },
    update: {
      payload: JSON.stringify(report),
      healthStatus: report.health.healthStatus,
      validationStatus: report.health.validationStatus,
      confidenceScore: report.health.confidenceScore,
      version,
      lastValidatedAt: new Date(report.health.lastValidation),
    },
  });

  return report;
}
