"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ControlCenterPayload } from "@/lib/control-center";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyExecutionOsExport,
  createExecutionOsSession,
  searchMessages,
  type AgentMessage,
  type ExecutionOsOverview,
  type ExecutionOsPayload,
  type ExecutionOsStatus,
} from "@/lib/execution-os";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("execution_os", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): ExecutionOsPayload {
  return JSON.parse(raw) as ExecutionOsPayload;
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
  const cursor = await prisma.cursorPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const claude = await prisma.claudePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const github = await prisma.githubPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const orchestrator = await prisma.packageOrchestratorSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
    orderBy: { version: "desc" },
  });
  const controlCenter = await prisma.controlCenterSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const knowledgeGraph = await prisma.knowledgeGraphSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    buildPlan: Boolean(buildPlan),
    cursorPackage: Boolean(cursor),
    claudePackage: Boolean(claude),
    githubPackage: Boolean(github),
    orchestrator: Boolean(orchestrator),
    controlCenter: Boolean(controlCenter),
    knowledgeGraph: Boolean(knowledgeGraph),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");

  return {
    prerequisites,
    blockingIssues,
    approvedSpec,
    approvedUag,
    buildPlan,
    cursor,
    claude,
    github,
    orchestrator,
    controlCenter,
    knowledgeGraph,
  };
}

export async function getExecutionOsOverview(
  projectId: string,
): Promise<ExecutionOsOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.executionOsSession.findMany({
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
      status: r.status as ExecutionOsStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function refreshExecutionOs(
  projectId: string,
): Promise<ExecutionOsPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Execution OS blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const {
    approvedSpec,
    approvedUag,
    buildPlan,
    cursor,
    claude,
    github,
    orchestrator,
    controlCenter,
    knowledgeGraph,
  } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required.");
  }

  const latest = await prisma.executionOsSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();

  const session = createExecutionOsSession({
    id,
    version,
    previous: latest ? parse(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      buildPlan: buildPlan
        ? (JSON.parse(buildPlan.payload) as BuildPlanPayload)
        : null,
      cursorPackage: cursor
        ? (JSON.parse(cursor.payload) as CursorPackagePayload)
        : null,
      claudePackage: claude
        ? (JSON.parse(claude.payload) as ClaudePackagePayload)
        : null,
      githubPackage: github
        ? (JSON.parse(github.payload) as GitHubPackagePayload)
        : null,
      orchestrator: orchestrator
        ? (JSON.parse(orchestrator.payload) as OrchestratorPayload)
        : null,
      controlCenter: controlCenter
        ? (JSON.parse(controlCenter.payload) as ControlCenterPayload)
        : null,
      knowledgeGraph: knowledgeGraph
        ? (JSON.parse(knowledgeGraph.payload) as KnowledgeGraphPayload)
        : null,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.executionOsSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.executionOsSession.create({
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

export async function exportExecutionOsSession(
  sessionId: string,
  format: ExportFormat,
): Promise<ExecutionOsPayload | null> {
  const row = await prisma.executionOsSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("execution_os", row.projectId);
  const next = applyExecutionOsExport(parse(row.payload), format);
  await prisma.executionOsSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function searchExecutionOsMessages(
  projectId: string,
  query: string,
): Promise<AgentMessage[]> {
  const overview = await getExecutionOsOverview(projectId);
  const bus = overview?.current?.snapshot.bus ?? [];
  return searchMessages(bus, query);
}
