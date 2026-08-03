import type { Project } from "@prisma/client";
import type { InterviewContext } from "./types";

function parseStringArray(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    return [value];
  }
  return [value];
}

export function toInterviewContext(project: Project): InterviewContext {
  return {
    startupName: project.startupName?.trim() || "Untitled Startup",
    ideaDescription:
      project.ideaDescription?.trim() || "A software product for modern teams.",
    customers: project.customers?.trim() || "Businesses",
    problem:
      project.problem?.trim() || "Inefficient workflows and fragmented tools.",
    platform: project.platform?.trim() || "SaaS",
    needsAuth: project.needsAuth ?? true,
    payments: parseStringArray(project.payments),
    needsAdmin: project.needsAdmin ?? true,
    needsFileUpload: project.needsFileUpload ?? false,
    aiFeatures: parseStringArray(project.aiFeatures),
    integrations: parseStringArray(project.integrations),
    launchDate: project.launchDate?.trim() || "Flexible",
    budget: project.budget,
  };
}
