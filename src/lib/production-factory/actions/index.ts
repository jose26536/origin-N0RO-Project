"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ImplementationFactoryPayload } from "@/lib/implementation-factory";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyProductionFactoryExport,
  createProductionFactorySession,
  transitionProductionFactoryStatus,
  type ProductionFactoryOverview,
  type ProductionFactoryPayload,
  type ProductionFactoryStatus,
} from "@/lib/production-factory";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("production_factory", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): ProductionFactoryPayload {
  return JSON.parse(raw) as ProductionFactoryPayload;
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
  const engineering = await prisma.engineeringSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const buildPlan = await prisma.buildPlannerSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const implementation = await prisma.implementationFactorySession.findFirst({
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
  const github = await prisma.githubPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    engineering: Boolean(engineering),
    buildPlan: Boolean(buildPlan),
    implementationFactory: Boolean(implementation),
    backendPackage: Boolean(backend),
    databasePackage: Boolean(database),
    apiPackage: Boolean(api),
    frontendPackage: Boolean(frontend),
    githubPackage: Boolean(github),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");
  if (!prerequisites.engineering) {
    blockingIssues.push("Approved Engineering Session");
  }
  if (!prerequisites.buildPlan) {
    blockingIssues.push("Approved/Completed Build Plan");
  }
  if (!prerequisites.implementationFactory) {
    blockingIssues.push("Approved/Completed Implementation Factory");
  }

  const softWarnings: string[] = [];
  if (!prerequisites.backendPackage) softWarnings.push("Backend Package (optional)");
  if (!prerequisites.databasePackage) softWarnings.push("Database Package (optional)");
  if (!prerequisites.apiPackage) softWarnings.push("API Package (optional)");
  if (!prerequisites.frontendPackage) softWarnings.push("Frontend Package (optional)");
  if (!prerequisites.githubPackage) softWarnings.push("GitHub Package (optional)");

  return {
    prerequisites,
    blockingIssues,
    softWarnings,
    approvedSpec,
    approvedUag,
    engineering,
    buildPlan,
    implementation,
    backend,
    database,
    api,
    frontend,
    github,
  };
}

export async function getProductionFactoryOverview(
  projectId: string,
): Promise<ProductionFactoryOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.productionFactorySession.findMany({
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
      status: r.status as ProductionFactoryStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runProductionFactory(
  projectId: string,
): Promise<ProductionFactoryPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Production Factory.");
  }
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Production Factory blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const {
    approvedSpec,
    approvedUag,
    engineering,
    buildPlan,
    implementation,
  } = prereq;
  if (
    !approvedSpec ||
    !approvedUag ||
    !engineering ||
    !buildPlan ||
    !implementation
  ) {
    throw new Error(
      "Production Factory requires Spec + UAG + Engineering + Build Plan + Implementation Factory.",
    );
  }

  const latest = await prisma.productionFactorySession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parse(latest.payload) : null;

  const session = createProductionFactorySession({
    id,
    version,
    previous,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      engineeringSession: JSON.parse(
        engineering.payload,
      ) as EngineeringSessionPayload,
      buildPlan: JSON.parse(buildPlan.payload) as BuildPlanPayload,
      implementationFactory: JSON.parse(
        implementation.payload,
      ) as ImplementationFactoryPayload,
      backendPackage: prereq.backend
        ? (JSON.parse(prereq.backend.payload) as BackendPackagePayload)
        : null,
      databasePackage: prereq.database
        ? (JSON.parse(prereq.database.payload) as DatabasePackagePayload)
        : null,
      apiPackage: prereq.api
        ? (JSON.parse(prereq.api.payload) as ApiPackagePayload)
        : null,
      frontendPackage: prereq.frontend
        ? (JSON.parse(prereq.frontend.payload) as FrontendPackagePayload)
        : null,
      githubPackage: prereq.github
        ? (JSON.parse(prereq.github.payload) as GitHubPackagePayload)
        : null,
      previous,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.productionFactorySession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.productionFactorySession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      projectSpecificationId: approvedSpec.id,
      projectSpecificationVersion: approvedSpec.version,
      implementationFactoryId: implementation.id,
      implementationFactoryVersion: implementation.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportProductionFactorySession(
  sessionId: string,
  format: ExportFormat,
): Promise<ProductionFactoryPayload | null> {
  const row = await prisma.productionFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("production_factory", row.projectId);
  const next = applyProductionFactoryExport(parse(row.payload), format);
  await prisma.productionFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionProductionFactory(
  sessionId: string,
  to: ProductionFactoryStatus,
): Promise<ProductionFactoryPayload | null> {
  const row = await prisma.productionFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("production_factory", row.projectId);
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
  const next = transitionProductionFactoryStatus(session, to);
  await prisma.productionFactorySession.update({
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

export async function commentProductionFactory(
  sessionId: string,
  body: string,
): Promise<ProductionFactoryPayload | null> {
  const row = await prisma.productionFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("production_factory", row.projectId);
  const session = parse(row.payload);
  const next: ProductionFactoryPayload = {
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
  await prisma.productionFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
