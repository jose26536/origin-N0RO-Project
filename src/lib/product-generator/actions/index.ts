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
import type { BuildPlanPayload } from "@/lib/build-planner";
import {
  abortSession,
  appendAudit,
  buildGenerationContext,
  createKernelSession,
  nextSessionVersion,
  resumeSession,
  retryFailedGenerators,
  rollbackSession,
  runKernelExecution,
  type GenerationSessionStatus,
  type ProductGenerationSessionPayload,
  type ProductGeneratorOverview,
} from "@/lib/product-generator";
import { assertTransition } from "@/lib/engineering/workflow";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("product_generator", projectId);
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

function parseBuildPlan(raw: string): BuildPlanPayload {
  return JSON.parse(raw) as BuildPlanPayload;
}

function parseSession(raw: string): ProductGenerationSessionPayload {
  return JSON.parse(raw) as ProductGenerationSessionPayload;
}

async function loadApprovedContext(projectId: string) {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Product Generator.");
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
  const approvedPlan = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  if (
    !approvedReq ||
    !approvedUc ||
    !approvedDm ||
    !approvedEng ||
    !approvedPlan
  ) {
    throw new Error(
      "Product Generator requires approved Requirements, Use Cases, Domain Model, Engineering Session, and Build Plan.",
    );
  }

  const engineeringSession = parseEngineering(approvedEng.payload);
  if (engineeringSession.ctoReview?.status !== "approved") {
    throw new Error("Product Generator requires an approved CTO Review.");
  }

  const context = buildGenerationContext({
    projectId,
    startupName: blueprint.startupName,
    requirements: parseRequirements(approvedReq.payload),
    useCases: parseUseCases(approvedUc.payload),
    domainModel: parseDomain(approvedDm.payload),
    engineeringSession,
    ctoReview: engineeringSession.ctoReview,
    buildPlan: parseBuildPlan(approvedPlan.payload),
  });

  return { context, approvedPlan };
}

export async function getProductGeneratorOverview(
  projectId: string,
): Promise<ProductGeneratorOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const plan = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  const rows = await prisma.productGenerationSession.findMany({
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
    buildPlanId: plan?.id ?? null,
    buildPlanVersion: plan?.version ?? null,
    buildPlanStatus: plan?.status ?? null,
    current: currentRow ? parseSession(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as GenerationSessionStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function openProductGeneratorSession(
  projectId: string,
): Promise<ProductGenerationSessionPayload> {
  const { context, approvedPlan } = await loadApprovedContext(projectId);
  const latest = await prisma.productGenerationSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  const previous =
    latest && latest.status === "draft" ? parseSession(latest.payload) : null;

  if (!previous && latest && latest.status !== "archived") {
    const prior = parseSession(latest.payload);
    prior.status = latest.status === "approved" || latest.status === "completed"
      ? "superseded"
      : "archived";
    prior.updatedAt = new Date().toISOString();
    await prisma.productGenerationSession.update({
      where: { id: latest.id },
      data: { status: prior.status, payload: JSON.stringify(prior) },
    });
  }

  const version = previous
    ? previous.version
    : nextSessionVersion(latest?.version);
  const session = await createKernelSession({
    id: previous?.id ?? crypto.randomUUID(),
    version,
    context,
    previous,
  });

  if (previous && latest) {
    await prisma.productGenerationSession.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(session),
        status: session.status,
        buildPlanId: approvedPlan.id,
        buildPlanVersion: approvedPlan.version,
        approvedAt: null,
      },
    });
  } else {
    await prisma.productGenerationSession.create({
      data: {
        id: session.id,
        projectId,
        version: session.version,
        status: session.status,
        buildPlanId: approvedPlan.id,
        buildPlanVersion: approvedPlan.version,
        payload: JSON.stringify(session),
      },
    });
  }

  return session;
}

export async function executeProductGenerator(
  sessionId: string,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const { context } = await loadApprovedContext(row.projectId);
  const current = parseSession(row.payload);
  const next = await runKernelExecution({ session: current, context });
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: {
      payload: JSON.stringify(next),
      status: next.status,
    },
  });
  return next;
}

export async function retryProductGenerator(
  sessionId: string,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const next = retryFailedGenerators(parseSession(row.payload));
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function resumeProductGenerator(
  sessionId: string,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const next = resumeSession(parseSession(row.payload));
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function abortProductGenerator(
  sessionId: string,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const next = abortSession(parseSession(row.payload));
  next.audit = appendAudit(next.audit, {
    action: "abort",
    generatorId: null,
    durationMs: null,
    inputVersion: next.contextChecksum,
    outputVersion: `session@${next.version}`,
    errors: [],
    warnings: [],
    actor: "product-generator",
  });
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function rollbackProductGenerator(
  sessionId: string,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const next = rollbackSession(parseSession(row.payload));
  next.audit = appendAudit(next.audit, {
    action: "rollback",
    generatorId: null,
    durationMs: null,
    inputVersion: next.contextChecksum,
    outputVersion: `session@${next.version}`,
    errors: [],
    warnings: [],
    actor: "product-generator",
  });
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionProductGenerator(
  sessionId: string,
  to: GenerationSessionStatus,
): Promise<ProductGenerationSessionPayload | null> {
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const session = parseSession(row.payload);
  // Map kernel statuses onto package workflow where possible
  const from =
    session.status === "completed"
      ? "approved"
      : session.status === "running" || session.status === "failed"
        ? "review"
        : session.status === "cancelled"
          ? "draft"
          : session.status;
  const target =
    to === "completed"
      ? "approved"
      : to === "running" || to === "failed" || to === "cancelled"
        ? to === "cancelled"
          ? "archived"
          : "review"
        : to;
  if (
    from === "draft" ||
    from === "review" ||
    from === "approved" ||
    from === "superseded" ||
    from === "archived"
  ) {
    if (
      target === "draft" ||
      target === "review" ||
      target === "approved" ||
      target === "superseded" ||
      target === "archived"
    ) {
      assertTransition(from, target);
    }
  }

  const now = new Date().toISOString();
  const next: ProductGenerationSessionPayload = {
    ...session,
    status: to,
    updatedAt: now,
    approvedAt: to === "approved" || to === "completed" ? now : session.approvedAt,
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Session ${session.status} → ${to}`,
        createdAt: now,
      },
    ],
    audit: appendAudit(session.audit, {
      action: "transitioned",
      generatorId: null,
      durationMs: null,
      inputVersion: session.contextChecksum,
      outputVersion: `session@${session.version}`,
      errors: [],
      warnings: [],
      actor: "product-generator",
    }),
  };

  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: {
      status: to,
      payload: JSON.stringify(next),
      approvedAt:
        to === "approved" || to === "completed" ? new Date(now) : row.approvedAt,
    },
  });
  return next;
}

export async function commentProductGenerator(
  sessionId: string,
  body: string,
): Promise<ProductGenerationSessionPayload | null> {
  if (!body.trim()) return null;
  const row = await prisma.productGenerationSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("product_generator", row.projectId);
  const session = parseSession(row.payload);
  const now = new Date().toISOString();
  const next: ProductGenerationSessionPayload = {
    ...session,
    comments: [
      { id: crypto.randomUUID(), body: body.trim(), createdAt: now },
      ...session.comments,
    ].slice(0, 100),
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: "commented",
        note: body.trim().slice(0, 80),
        createdAt: now,
      },
    ],
    audit: appendAudit(session.audit, {
      action: "commented",
      generatorId: null,
      durationMs: null,
      inputVersion: session.contextChecksum,
      outputVersion: `session@${session.version}`,
      errors: [],
      warnings: [],
      actor: "reviewer",
    }),
    updatedAt: now,
  };
  await prisma.productGenerationSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
