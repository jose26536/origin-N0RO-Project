"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { DatabasePackagePayload } from "@/lib/database-package";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyBuildAgentExport,
  createBuildAgentSession,
  type BuildAgentOverview,
  type BuildAgentPayload,
  type BuildAgentStatus,
} from "@/lib/build-agent";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("build_agent", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): BuildAgentPayload {
  return JSON.parse(raw) as BuildAgentPayload;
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
  const executionOs = await prisma.executionOsSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });
  const sandbox = await prisma.executionSandboxSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    buildPlan: Boolean(buildPlan),
    backendPackage: Boolean(backend),
    databasePackage: Boolean(database),
    apiPackage: Boolean(api),
    frontendPackage: Boolean(frontend),
    executionOs: Boolean(executionOs),
    sandbox: Boolean(sandbox),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");
  if (!prerequisites.buildPlan) {
    blockingIssues.push("Approved/Completed Build Plan");
  }

  return {
    prerequisites,
    blockingIssues,
    approvedSpec,
    approvedUag,
    buildPlan,
    backend,
    database,
    api,
    frontend,
    qa,
    executionOs,
    sandbox,
  };
}

async function persistAuditRows(
  sessionId: string,
  projectId: string,
  session: BuildAgentPayload,
) {
  for (const a of session.snapshot.assignments) {
    await prisma.workerAssignment.create({
      data: {
        id: a.id,
        sessionId,
        projectId,
        version: a.version,
        workerId: a.workerId,
        moduleId: a.moduleId,
        moduleName: a.moduleName,
        status: a.status,
        parallelGroup: a.parallelGroup,
        payload: JSON.stringify(a),
      },
    });
  }
  for (const e of session.snapshot.executions) {
    await prisma.moduleExecution.create({
      data: {
        id: e.id,
        sessionId,
        projectId,
        moduleId: e.moduleId,
        workerId: e.workerId,
        status: e.status,
        payload: JSON.stringify(e),
      },
    });
  }
  for (const c of session.snapshot.checkpoints) {
    await prisma.buildCheckpoint.create({
      data: {
        id: c.id,
        sessionId,
        projectId,
        moduleId: c.moduleId,
        moduleName: c.moduleName,
        workerId: c.workerId,
        validation: c.validation,
        payload: JSON.stringify(c),
      },
    });
  }
}

export async function getBuildAgentOverview(
  projectId: string,
): Promise<BuildAgentOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.buildAgentSession.findMany({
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
    current: currentRow ? parse(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as BuildAgentStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function refreshBuildAgent(
  projectId: string,
  changedModuleIds?: string[],
): Promise<BuildAgentPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Build Agent blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  if (!prereq.approvedSpec || !prereq.approvedUag || !prereq.buildPlan) {
    throw new Error("Approved Project Specification and Build Plan required.");
  }

  const latest = await prisma.buildAgentSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();

  const session = createBuildAgentSession({
    id,
    version,
    previous: latest ? parse(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        prereq.approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      buildPlan: JSON.parse(prereq.buildPlan.payload) as BuildPlanPayload,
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
      qaPackage: prereq.qa
        ? (JSON.parse(prereq.qa.payload) as QaPackagePayload)
        : null,
      executionOs: prereq.executionOs
        ? (JSON.parse(prereq.executionOs.payload) as ExecutionOsPayload)
        : null,
      sandbox: prereq.sandbox
        ? (JSON.parse(prereq.sandbox.payload) as SandboxPayload)
        : null,
      previous: latest ? parse(latest.payload) : null,
      changedModuleIds,
      uagSessionId: prereq.approvedUag.id,
      uagSessionVersion: prereq.approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.buildAgentSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.buildAgentSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: prereq.approvedUag.id,
      uagSessionVersion: prereq.approvedUag.version,
      projectSpecificationId: prereq.approvedSpec.id,
      projectSpecificationVersion: prereq.approvedSpec.version,
      buildPlanId: prereq.buildPlan.id,
      buildPlanVersion: prereq.buildPlan.version,
      payload: JSON.stringify(session),
    },
  });

  await persistAuditRows(id, projectId, session);
  return session;
}

export async function exportBuildAgentSession(
  sessionId: string,
  format: ExportFormat,
): Promise<BuildAgentPayload | null> {
  const row = await prisma.buildAgentSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("build_agent", row.projectId);
  const next = applyBuildAgentExport(parse(row.payload), format);
  await prisma.buildAgentSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}
