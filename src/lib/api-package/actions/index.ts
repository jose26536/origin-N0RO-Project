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
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyApiExport,
  createApiPackageSession,
  transitionApiPackageStatus,
  type ApiPackageOverview,
  type ApiPackagePayload,
  type ApiPackageStatus,
} from "@/lib/api-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("api_package", projectId);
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

function parseSession(raw: string): ApiPackagePayload {
  return JSON.parse(raw) as ApiPackagePayload;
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
  const approvedBackend = await prisma.backendPackageSession.findFirst({
    where: {
      projectId,
      status: { in: ["completed", "approved"] },
    },
    orderBy: { version: "desc" },
  });
  const approvedDatabase = await prisma.databasePackageSession.findFirst({
    where: {
      projectId,
      status: { in: ["completed", "approved"] },
    },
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
    backendPackage: Boolean(approvedBackend),
    databasePackage: Boolean(approvedDatabase),
    uag: Boolean(approvedUag),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.requirements) blockingIssues.push("Approved Requirements");
  if (!prerequisites.useCases) blockingIssues.push("Approved Use Cases");
  if (!prerequisites.domainModel) blockingIssues.push("Approved Domain Model");
  if (!prerequisites.engineering)
    blockingIssues.push("Approved Engineering Session");
  if (!prerequisites.ctoReview) blockingIssues.push("Approved CTO Review");
  if (!prerequisites.buildPlan) blockingIssues.push("Approved Build Plan");
  if (!prerequisites.backendPackage)
    blockingIssues.push("Approved/Completed Backend Package");
  if (!prerequisites.databasePackage)
    blockingIssues.push("Approved/Completed Database Package");
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");

  return {
    prerequisites,
    blockingIssues,
    approvedReq,
    approvedUc,
    approvedDm,
    approvedEng,
    approvedPlan,
    approvedBackend,
    approvedDatabase,
    approvedUag,
    engineering,
  };
}

export async function getApiPackageOverview(
  projectId: string,
): Promise<ApiPackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.apiPackageSession.findMany({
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
      status: r.status as ApiPackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runApiPackageGenerator(
  projectId: string,
): Promise<ApiPackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for API Package Generator.");
  }

  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `API Package Generator blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const {
    approvedReq,
    approvedUc,
    approvedDm,
    approvedPlan,
    approvedBackend,
    approvedDatabase,
    approvedUag,
    engineering,
  } = prereq;

  if (
    !approvedReq ||
    !approvedUc ||
    !approvedDm ||
    !approvedPlan ||
    !approvedBackend ||
    !approvedDatabase ||
    !approvedUag ||
    !engineering
  ) {
    throw new Error("API Package Generator prerequisites incomplete.");
  }

  const latest = await prisma.apiPackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseSession(latest.payload) : null;

  const session = createApiPackageSession({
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
      backendPackage: JSON.parse(approvedBackend.payload) as BackendPackagePayload,
      databasePackage: JSON.parse(
        approvedDatabase.payload,
      ) as DatabasePackagePayload,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.apiPackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.apiPackageSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      backendPackageId: approvedBackend.id,
      backendPackageVersion: approvedBackend.version,
      databasePackageId: approvedDatabase.id,
      databasePackageVersion: approvedDatabase.version,
      domainModelId: approvedDm.id,
      domainModelVersion: approvedDm.version,
      buildPlanId: approvedPlan.id,
      buildPlanVersion: approvedPlan.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportApiPackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<ApiPackagePayload | null> {
  const row = await prisma.apiPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("api_package", row.projectId);
  const next = applyApiExport(parseSession(row.payload), format);
  await prisma.apiPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionApiPackage(
  sessionId: string,
  to: ApiPackageStatus,
): Promise<ApiPackagePayload | null> {
  const row = await prisma.apiPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("api_package", row.projectId);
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

  const next = transitionApiPackageStatus(session, to);
  await prisma.apiPackageSession.update({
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

export async function commentApiPackage(
  sessionId: string,
  body: string,
): Promise<ApiPackagePayload | null> {
  const row = await prisma.apiPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("api_package", row.projectId);
  const session = parseSession(row.payload);
  const next: ApiPackagePayload = {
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
  await prisma.apiPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
