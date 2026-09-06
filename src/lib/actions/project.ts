"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import {
  attachDraftGrant,
  attachUserSession,
  requireProjectAccess,
} from "@/lib/auth/guards";
import {
  completeInterviewSchema,
  saveAnswerSchema,
} from "@/lib/interview/schemas";
import type { ProjectSnapshot } from "@/lib/interview/types";

function toSnapshot(project: {
  id: string;
  status: string;
  currentStep: number;
  startupName: string | null;
  ideaDescription: string | null;
  customers: string | null;
  problem: string | null;
  platform: string | null;
  needsAuth: boolean | null;
  payments: string | null;
  needsAdmin: boolean | null;
  needsFileUpload: boolean | null;
  aiFeatures: string | null;
  integrations: string | null;
  launchDate: string | null;
  budget: number | null;
}): ProjectSnapshot {
  return {
    id: project.id,
    status: project.status,
    currentStep: project.currentStep,
    startupName: project.startupName,
    ideaDescription: project.ideaDescription,
    customers: project.customers,
    problem: project.problem,
    platform: project.platform,
    needsAuth: project.needsAuth,
    payments: project.payments,
    needsAdmin: project.needsAdmin,
    needsFileUpload: project.needsFileUpload,
    aiFeatures: project.aiFeatures,
    integrations: project.integrations,
    launchDate: project.launchDate,
    budget: project.budget,
  };
}

function serializeValue(
  field: string,
  value: string | number | boolean | string[],
): string | number | boolean {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  if (field === "budget" && typeof value === "string") {
    return Number(value);
  }
  return value;
}

export async function createProject(): Promise<ProjectSnapshot> {
  const project = await prisma.project.create({
    data: {
      status: "draft",
      currentStep: 0,
    },
  });

  await attachDraftGrant(project.id);
  return toSnapshot(project);
}

export async function getProject(
  projectId: string,
): Promise<ProjectSnapshot | null> {
  await requireProjectAccess(projectId);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!project) return null;
  return toSnapshot(project);
}

export async function saveAnswer(input: unknown): Promise<ProjectSnapshot> {
  const data = saveAnswerSchema.parse(input);
  await requireProjectAccess(data.projectId);
  const serialized = serializeValue(data.field, data.value);

  const project = await prisma.project.update({
    where: { id: data.projectId },
    data: {
      [data.field]: serialized,
      currentStep: data.step + 1,
      status: "draft",
    },
  });

  return toSnapshot(project);
}

export async function completeInterview(
  input: unknown,
): Promise<ProjectSnapshot> {
  const data = completeInterviewSchema.parse(input);
  await requireProjectAccess(data.projectId);

  if (data.authMethod === "password" && !data.password) {
    throw new Error("Password is required.");
  }

  if (data.authMethod === "password" && data.password!.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const existing = await prisma.user.findUnique({
    where: { email: data.email.toLowerCase() },
  });

  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  const passwordHash =
    data.authMethod === "password" && data.password
      ? await bcrypt.hash(data.password, 12)
      : null;

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash,
        authMethod: data.authMethod,
      },
    });

    return tx.project.update({
      where: { id: data.projectId },
      data: {
        userId: user.id,
        status: "analysing",
        currentStep: 14,
        completedAt: new Date(),
      },
    });
  });

  if (result.userId) {
    await attachUserSession(result.userId);
  }
  return toSnapshot(result);
}

  if (data.authMethod === "password" && data.password!.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const existing = await prisma.user.findUnique({
    where: { email: data.email.toLowerCase() },
  });

  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  const passwordHash =
    data.authMethod === "password" && data.password
      ? await bcrypt.hash(data.password, 12)
      : null;

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash,
        authMethod: data.authMethod,
      },
    });

    return tx.project.update({
      where: { id: data.projectId },
      data: {
        userId: user.id,
        status: "analysing",
        currentStep: 14,
        completedAt: new Date(),
      },
    });
  });

  return toSnapshot(result);
}
