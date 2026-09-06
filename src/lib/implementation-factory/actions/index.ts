"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { AiFactoryPayload } from "@/lib/ai-factory";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyImplementationFactoryExport,
  createImplementationFactorySession,
  transitionImplementationFactoryStatus,
  type ImplementationFactoryOverview,
  type ImplementationFactoryPayload,
  type ImplementationFactoryStatus,
} from "@/lib/implementation-factory";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("implementation_factory", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): ImplementationFactoryPayload {
  return JSON.parse(raw) as ImplementationFactoryPayload;
}

async function loadPrerequisites(projectId: string) {
  const approvedSpec = await prisma.projectAssemblySession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedUag = await prisma.universalArtifactSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const domainModel = await prisma.domainModelPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const engineering = await prisma.engineeringSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const buildPlan = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const backend = await prisma.backendPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const database = await prisma.databasePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const api = await prisma.apiPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const frontend = await prisma.frontendPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const qa = await prisma.qaPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const cursor = await prisma.cursorPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "running"] } },
    orderBy: { version: "desc" },
  });
  const aiFactory = await prisma.aiFactorySession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "running", "failed"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    domainModel: Boolean(domainModel),
    engineering: Boolean(engineering),
    buildPlan: Boolean(buildPlan),
    backendPackage: Boolean(backend),
    databasePackage: Boolean(database),
    apiPackage: Boolean(api),
    frontendPackage: Boolean(frontend),
    qaPackage: Boolean(qa),
    cursorPackage: Boolean(cursor),
    aiFactory: Boolean(aiFactory),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");
  if (!prerequisites.domainModel) blockingIssues.push("Approved Domain Model");
  if (!prerequisites.engineering) {
    blockingIssues.push("Approved Engineering Session");
  }
  if (!prerequisites.buildPlan) blockingIssues.push("Approved/Completed Build Plan");
  if (!prerequisites.backendPackage) {
    blockingIssues.push("Approved/Completed Backend Package");
  }
  if (!prerequisites.databasePackage) {
    blockingIssues.push("Approved/Completed Database Package");
  }
  if (!prerequisites.apiPackage) {
    blockingIssues.push("Approved/Completed API Package");
  }
  if (!prerequisites.frontendPackage) {
    blockingIssues.push("Approved/Completed Frontend Package");
  }

  const softWarnings: string[] = [];
  if (!prerequisites.cursorPackage) softWarnings.push("Cursor Package (optional)");
  if (!prerequisites.aiFactory) softWarnings.push("AI Factory (optional)");
  if (!prerequisites.qaPackage) softWarnings.push("QA Package (optional)");

  return {
    prerequisites,
    blockingIssues,
    softWarnings,
    approvedSpec,
    approvedUag,
    domainModel,
    engineering,
    buildPlan,
    backend,
    database,
    api,
    frontend,
    qa,
    cursor,
    aiFactory,
  };
}

export async function getImplementationFactoryOverview(
  projectId: string,
): Promise<ImplementationFactoryOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.implementationFactorySession.findMany({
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
    softWarnings: prereq.softWarnings,
    current: currentRow ? parse(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as ImplementationFactoryStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runImplementationFactory(
  projectId: string,
  changedModuleIds?: string[],
): Promise<ImplementationFactoryPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Implementation Factory.");
  }
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Implementation Factory blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const {
    approvedSpec,
    approvedUag,
    domainModel,
    engineering,
    buildPlan,
    backend,
    database,
    api,
    frontend,
  } = prereq;
  if (
    !approvedSpec ||
    !approvedUag ||
    !domainModel ||
    !engineering ||
    !buildPlan ||
    !backend ||
    !database ||
    !api ||
    !frontend
  ) {
    throw new Error("Implementation Factory requires approved packages — never invent.");
  }

  const latest = await prisma.implementationFactorySession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parse(latest.payload) : null;

  const session = createImplementationFactorySession({
    id,
    version,
    previous,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      domainModel: JSON.parse(domainModel.payload) as DomainModelPackagePayload,
      engineeringSession: JSON.parse(
        engineering.payload,
      ) as EngineeringSessionPayload,
      buildPlan: JSON.parse(buildPlan.payload) as BuildPlanPayload,
      backendPackage: JSON.parse(backend.payload) as BackendPackagePayload,
      databasePackage: JSON.parse(database.payload) as DatabasePackagePayload,
      apiPackage: JSON.parse(api.payload) as ApiPackagePayload,
      frontendPackage: JSON.parse(frontend.payload) as FrontendPackagePayload,
      qaPackage: prereq.qa
        ? (JSON.parse(prereq.qa.payload) as QaPackagePayload)
        : null,
      cursorPackage: prereq.cursor
        ? (JSON.parse(prereq.cursor.payload) as CursorPackagePayload)
        : null,
      aiFactory: prereq.aiFactory
        ? (JSON.parse(prereq.aiFactory.payload) as AiFactoryPayload)
        : null,
      previous,
      changedModuleIds,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.implementationFactorySession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.implementationFactorySession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      projectSpecificationId: approvedSpec.id,
      projectSpecificationVersion: approvedSpec.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportImplementationFactorySession(
  sessionId: string,
  format: ExportFormat,
): Promise<ImplementationFactoryPayload | null> {
  const row = await prisma.implementationFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("implementation_factory", row.projectId);
  const next = applyImplementationFactoryExport(parse(row.payload), format);
  await prisma.implementationFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionImplementationFactory(
  sessionId: string,
  to: ImplementationFactoryStatus,
): Promise<ImplementationFactoryPayload | null> {
  const row = await prisma.implementationFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("implementation_factory", row.projectId);
  const session = parse(row.payload);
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
  const next = transitionImplementationFactoryStatus(session, to);
  await prisma.implementationFactorySession.update({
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

export async function commentImplementationFactory(
  sessionId: string,
  body: string,
): Promise<ImplementationFactoryPayload | null> {
  const row = await prisma.implementationFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("implementation_factory", row.projectId);
  const session = parse(row.payload);
  const next: ImplementationFactoryPayload = {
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
  await prisma.implementationFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
