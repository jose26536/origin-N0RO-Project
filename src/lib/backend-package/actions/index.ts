"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import {
  applyIntelligenceToPackage,
  type RequirementsPackagePayload,
} from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyBackendExport,
  createBackendPackageSession,
  transitionBackendPackageStatus,
  type BackendPackageOverview,
  type BackendPackagePayload,
  type BackendPackageStatus,
} from "@/lib/backend-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("backend_package", projectId);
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

function parseSession(raw: string): BackendPackagePayload {
  return JSON.parse(raw) as BackendPackagePayload;
}

async function loadPrerequisites(projectId: string) {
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
  const approvedUag = await prisma.universalArtifactSession.findFirst({
    where: {
      projectId,
      status: { in: ["completed", "approved"] },
    },
    orderBy: { version: "desc" },
  });

  const engineering = approvedEng
    ? (JSON.parse(approvedEng.payload) as EngineeringSessionPayload)
    : null;

  const prerequisites = {
    requirements: Boolean(approvedReq),
    useCases: Boolean(approvedUc),
    domainModel: Boolean(approvedDm),
    engineering: Boolean(approvedEng),
    ctoReview: engineering?.ctoReview?.status === "approved",
    buildPlan: Boolean(approvedPlan),
    uag: Boolean(approvedUag),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.requirements) blockingIssues.push("Approved Requirements");
  if (!prerequisites.useCases) blockingIssues.push("Approved Use Cases");
  if (!prerequisites.domainModel) blockingIssues.push("Approved Domain Model");
  if (!prerequisites.engineering) blockingIssues.push("Approved Engineering Session");
  if (!prerequisites.ctoReview) blockingIssues.push("Approved CTO Review");
  if (!prerequisites.buildPlan) blockingIssues.push("Approved Build Plan");
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");

  return {
    prerequisites,
    blockingIssues,
    approvedReq,
    approvedUc,
    approvedDm,
    approvedEng,
    approvedPlan,
    approvedUag,
    engineering,
  };
}

export async function getBackendPackageOverview(
  projectId: string,
): Promise<BackendPackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.backendPackageSession.findMany({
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
    prerequisites: prereq.prerequisites,
    blockingIssues: prereq.blockingIssues,
    current: currentRow ? parseSession(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as BackendPackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runBackendPackageGenerator(
  projectId: string,
): Promise<BackendPackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Backend Package Generator.");
  }

  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Backend Package Generator blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const {
    approvedReq,
    approvedUc,
    approvedDm,
    approvedPlan,
    approvedUag,
    engineering,
  } = prereq;

  if (
    !approvedReq ||
    !approvedUc ||
    !approvedDm ||
    !approvedPlan ||
    !approvedUag ||
    !engineering
  ) {
    throw new Error("Backend Package Generator prerequisites incomplete.");
  }

  const latest = await prisma.backendPackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseSession(latest.payload) : null;

  const session = createBackendPackageSession({
    id,
    version,
    previous,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      requirements: parseRequirements(approvedReq.payload),
      useCases: JSON.parse(approvedUc.payload) as UseCasesPackagePayload,
      domainModel: JSON.parse(approvedDm.payload) as DomainModelPackagePayload,
      engineeringSession: engineering,
      buildPlan: JSON.parse(approvedPlan.payload) as BuildPlanPayload,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.backendPackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.backendPackageSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      domainModelId: approvedDm.id,
      domainModelVersion: approvedDm.version,
      buildPlanId: approvedPlan.id,
      buildPlanVersion: approvedPlan.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportBackendPackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<BackendPackagePayload | null> {
  const row = await prisma.backendPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("backend_package", row.projectId);
  const next = applyBackendExport(parseSession(row.payload), format);
  await prisma.backendPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionBackendPackage(
  sessionId: string,
  to: BackendPackageStatus,
): Promise<BackendPackagePayload | null> {
  const row = await prisma.backendPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("backend_package", row.projectId);
  const session = parseSession(row.payload);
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
      : to === "running" || to === "failed"
        ? "review"
        : to === "cancelled"
          ? "archived"
          : to;
  if (
    (from === "draft" ||
      from === "review" ||
      from === "approved" ||
      from === "superseded" ||
      from === "archived") &&
    (target === "draft" ||
      target === "review" ||
      target === "approved" ||
      target === "superseded" ||
      target === "archived")
  ) {
    assertTransition(from, target);
  }

  const next = transitionBackendPackageStatus(session, to);
  await prisma.backendPackageSession.update({
    where: { id: sessionId },
    data: {
      payload: JSON.stringify(next),
      status: next.status,
      approvedAt:
        to === "approved" || to === "completed"
          ? new Date(next.approvedAt ?? Date.now())
          : row.approvedAt,
    },
  });
  return next;
}

export async function commentBackendPackage(
  sessionId: string,
  body: string,
): Promise<BackendPackagePayload | null> {
  const row = await prisma.backendPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("backend_package", row.projectId);
  const session = parseSession(row.payload);
  const next: BackendPackagePayload = {
    ...session,
    comments: [
      ...session.comments,
      {
        id: crypto.randomUUID(),
        body: body.trim(),
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
  await prisma.backendPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
