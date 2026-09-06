"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import {
  applyIntelligenceToPackage,
  type RequirementsPackagePayload,
} from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import {
  assertBuildPlannerTransition,
  buildBuildPlan,
  type BuildPlanPayload,
  type BuildPlannerOverview,
  type BuildPlannerStatus,
} from "@/lib/build-planner";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("build_planner", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseRequirements(raw: string): RequirementsPackagePayload {
  const pkg = JSON.parse(raw) as RequirementsPackagePayload;
  if (!pkg.intelligence) {
    try {
      return applyIntelligenceToPackage(pkg);
    } catch {
      return { ...pkg, intelligence: null };
    }
  }
  return pkg;
}

function parseUseCases(raw: string): UseCasesPackagePayload {
  return JSON.parse(raw) as UseCasesPackagePayload;
}

function parseDomain(raw: string): DomainModelPackagePayload {
  return JSON.parse(raw) as DomainModelPackagePayload;
}

function parseEngineering(raw: string): EngineeringSessionPayload {
  return JSON.parse(raw) as EngineeringSessionPayload;
}

function parsePlan(raw: string): BuildPlanPayload {
  return JSON.parse(raw) as BuildPlanPayload;
}

export async function getBuildPlannerOverview(
  projectId: string,
): Promise<BuildPlannerOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const engRows = await prisma.engineeringSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const engRow =
    engRows.find((r) => r.status === "approved") ??
    engRows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    null;
  const eng = engRow ? parseEngineering(engRow.payload) : null;

  const rows = await prisma.buildPlannerSession.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived" && r.status !== "superseded") ??
    rows[0] ??
    null;

  return {
    projectId,
    startupName: blueprint.startupName,
    engineeringSessionId: engRow?.id ?? null,
    engineeringSessionVersion: engRow?.version ?? null,
    engineeringSessionStatus:
      (engRow?.status as BuildPlannerStatus | null) ?? null,
    ctoReviewId: eng?.ctoReview?.id ?? null,
    ctoReviewStatus: eng?.ctoReview?.status ?? null,
    current: currentRow ? parsePlan(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as BuildPlannerStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

/**
 * Product Generator consume hook — returns the latest approved Build Plan only.
 * Product Generator must not invent planning; it reads this artifact.
 */
export async function getApprovedBuildPlanForProductGenerator(
  projectId: string,
): Promise<BuildPlanPayload | null> {
  const row = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  return row ? parsePlan(row.payload) : null;
}

export async function runBuildPlanner(
  projectId: string,
): Promise<BuildPlanPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required before running Build Planner.");
  }

  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedDm = await prisma.domainModelPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedEng = await prisma.engineeringSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  if (!approvedReq || !approvedUc || !approvedDm || !approvedEng) {
    throw new Error(
      "Build Planner requires approved Requirements, Use Cases, Domain Model, and Engineering Session.",
    );
  }

  const engineeringSession = parseEngineering(approvedEng.payload);
  if (engineeringSession.ctoReview?.status !== "approved") {
    throw new Error("Build Planner requires an approved CTO Review.");
  }

  const latest = await prisma.buildPlannerSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  const previous =
    latest && latest.status === "draft" ? parsePlan(latest.payload) : null;
  const version = previous ? previous.version : (latest?.version ?? 0) + 1;
  const id = previous?.id ?? crypto.randomUUID();

  // Supersede prior non-draft active plans when creating a new version
  if (!previous && latest && latest.status !== "archived") {
    const prior = parsePlan(latest.payload);
    prior.status = latest.status === "approved" ? "superseded" : "archived";
    prior.updatedAt = new Date().toISOString();
    prior.history = [
      ...prior.history,
      {
        id: crypto.randomUUID(),
        action: prior.status,
        note: `Plan v${prior.version} ${prior.status}`,
        createdAt: prior.updatedAt,
      },
    ];
    await prisma.buildPlannerSession.update({
      where: { id: latest.id },
      data: {
        status: prior.status,
        payload: JSON.stringify(prior),
      },
    });
  }

  const plan = buildBuildPlan({
    id,
    projectId,
    startupName: blueprint.startupName,
    version: previous ? previous.version : version,
    domainModel: parseDomain(approvedDm.payload),
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    engineeringSession,
    ctoReview: engineeringSession.ctoReview,
    previous,
  });

  if (previous && latest) {
    await prisma.buildPlannerSession.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(plan),
        status: plan.status,
        engineeringSessionId: approvedEng.id,
        engineeringSessionVersion: approvedEng.version,
        ctoReviewId: engineeringSession.ctoReview.id,
        approvedAt: null,
      },
    });
  } else {
    await prisma.buildPlannerSession.create({
      data: {
        id: plan.id,
        projectId,
        version: plan.version,
        status: plan.status,
        engineeringSessionId: approvedEng.id,
        engineeringSessionVersion: approvedEng.version,
        ctoReviewId: engineeringSession.ctoReview.id,
        payload: JSON.stringify(plan),
      },
    });
  }

  return plan;
}

export async function transitionBuildPlanner(
  sessionId: string,
  to: BuildPlannerStatus,
): Promise<BuildPlanPayload | null> {
  const row = await prisma.buildPlannerSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("build_planner", row.projectId);
  const plan = parsePlan(row.payload);
  const from = plan.status;
  assertBuildPlannerTransition(from, to);

  if (to === "approved") {
    const errors = plan.validation.filter((v) => v.severity === "error");
    if (errors.length > 0) {
      throw new Error(
        `Cannot approve Build Plan: ${errors.length} validation error(s).`,
      );
    }
  }

  const now = new Date().toISOString();
  const next: BuildPlanPayload = {
    ...plan,
    status: to,
    updatedAt: now,
    approvedAt: to === "approved" ? now : plan.approvedAt,
    history: [
      ...plan.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Plan ${from} → ${to}`,
        createdAt: now,
      },
    ],
    audit: [
      ...plan.audit,
      {
        id: crypto.randomUUID(),
        action: "transitioned",
        actor: "build-planner",
        targetType: "build_plan",
        targetId: plan.id,
        note: `${from} → ${to}`,
        createdAt: now,
      },
    ],
  };

  await prisma.buildPlannerSession.update({
    where: { id: sessionId },
    data: {
      status: to,
      payload: JSON.stringify(next),
      approvedAt: to === "approved" ? new Date(now) : row.approvedAt,
    },
  });
  return next;
}

export async function approveBuildPlanner(
  sessionId: string,
): Promise<BuildPlanPayload | null> {
  const row = await prisma.buildPlannerSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("build_planner", row.projectId);
  const plan = parsePlan(row.payload);
  if (plan.status === "draft") {
    await transitionBuildPlanner(sessionId, "review");
  }
  return transitionBuildPlanner(sessionId, "approved");
}

export async function commentBuildPlanner(
  sessionId: string,
  body: string,
): Promise<BuildPlanPayload | null> {
  if (!body.trim()) return null;
  const row = await prisma.buildPlannerSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("build_planner", row.projectId);
  const plan = parsePlan(row.payload);
  const now = new Date().toISOString();
  const next: BuildPlanPayload = {
    ...plan,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...plan.comments,
    ].slice(0, 100),
    history: [
      ...plan.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    audit: [
      ...plan.audit,
      {
        id: crypto.randomUUID(),
        action: "commented",
        actor: "reviewer",
        targetType: "build_plan",
        targetId: plan.id,
        note: body.trim().slice(0, 120),
        createdAt: now,
      },
    ],
    updatedAt: now,
  };
  await prisma.buildPlannerSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
