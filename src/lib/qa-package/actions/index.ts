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
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyQaExport,
  createQaPackageSession,
  transitionQaPackageStatus,
  type QaPackageOverview,
  type QaPackagePayload,
  type QaPackageStatus,
} from "@/lib/qa-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("qa_package", projectId);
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

function parseSession(raw: string): QaPackagePayload {
  return JSON.parse(raw) as QaPackagePayload;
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
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedDatabase = await prisma.databasePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedApi = await prisma.apiPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedFrontend = await prisma.frontendPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedUag = await prisma.universalArtifactSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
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
    apiPackage: Boolean(approvedApi),
    frontendPackage: Boolean(approvedFrontend),
    uag: Boolean(approvedUag),
  };

  const blockingIssues: string[] = [];
  for (const [key, ok] of Object.entries(prerequisites)) {
    if (!ok) {
      blockingIssues.push(
        key === "ctoReview"
          ? "Approved CTO Review"
          : `Approved ${key.replace(/([A-Z])/g, " $1")}`.replace(
              /^Approved  /,
              "Approved ",
            ),
      );
    }
  }

  return {
    prerequisites,
    blockingIssues,
    approvedReq,
    approvedUc,
    approvedDm,
    approvedPlan,
    approvedBackend,
    approvedDatabase,
    approvedApi,
    approvedFrontend,
    approvedUag,
    engineering,
  };
}

export async function getQaPackageOverview(
  projectId: string,
): Promise<QaPackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.qaPackageSession.findMany({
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
      status: r.status as QaPackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runQaPackageGenerator(
  projectId: string,
): Promise<QaPackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `QA Package Generator blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const {
    approvedReq,
    approvedUc,
    approvedDm,
    approvedPlan,
    approvedBackend,
    approvedDatabase,
    approvedApi,
    approvedFrontend,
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
    !approvedApi ||
    !approvedFrontend ||
    !approvedUag ||
    !engineering
  ) {
    throw new Error("QA Package prerequisites incomplete.");
  }

  const latest = await prisma.qaPackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const session = createQaPackageSession({
    id,
    version,
    previous: latest ? parseSession(latest.payload) : null,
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
      apiPackage: JSON.parse(approvedApi.payload) as ApiPackagePayload,
      frontendPackage: JSON.parse(
        approvedFrontend.payload,
      ) as FrontendPackagePayload,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.qaPackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.qaPackageSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      frontendPackageId: approvedFrontend.id,
      frontendPackageVersion: approvedFrontend.version,
      apiPackageId: approvedApi.id,
      apiPackageVersion: approvedApi.version,
      backendPackageId: approvedBackend.id,
      backendPackageVersion: approvedBackend.version,
      domainModelId: approvedDm.id,
      domainModelVersion: approvedDm.version,
      buildPlanId: approvedPlan.id,
      buildPlanVersion: approvedPlan.version,
      payload: JSON.stringify(session),
    },
  });
  return session;
}

export async function exportQaPackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<QaPackagePayload | null> {
  const row = await prisma.qaPackageSession.findUnique({ where: { id: sessionId } });
  if (!row) return null;
  await requireCustomerBrainMode("qa_package", row.projectId);
  const next = applyQaExport(parseSession(row.payload), format);
  await prisma.qaPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionQaPackage(
  sessionId: string,
  to: QaPackageStatus,
): Promise<QaPackagePayload | null> {
  const row = await prisma.qaPackageSession.findUnique({ where: { id: sessionId } });
  if (!row) return null;
  await requireCustomerBrainMode("qa_package", row.projectId);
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
  const next = transitionQaPackageStatus(session, to);
  await prisma.qaPackageSession.update({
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

export async function commentQaPackage(
  sessionId: string,
  body: string,
): Promise<QaPackagePayload | null> {
  const row = await prisma.qaPackageSession.findUnique({ where: { id: sessionId } });
  if (!row) return null;
  await requireCustomerBrainMode("qa_package", row.projectId);
  const session = parseSession(row.payload);
  const next: QaPackagePayload = {
    ...session,
    comments: [
      ...session.comments,
      { id: crypto.randomUUID(), body: body.trim(), createdAt: new Date().toISOString() },
    ],
    updatedAt: new Date().toISOString(),
  };
  await prisma.qaPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
