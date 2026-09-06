"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { BuildAgentPayload } from "@/lib/build-agent";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyCursorExport,
  createCursorPackageSession,
  transitionCursorPackageStatus,
  type CursorPackageOverview,
  type CursorPackagePayload,
  type CursorPackageStatus,
} from "@/lib/cursor-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("cursor_package", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseSession(raw: string): CursorPackagePayload {
  return JSON.parse(raw) as CursorPackagePayload;
}

function parseSpec(raw: string): ProjectAssemblyPayload {
  return JSON.parse(raw) as ProjectAssemblyPayload;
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
  const buildAgent = await prisma.buildAgentSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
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
  const knowledgeGraph = await prisma.knowledgeGraphSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const claude = await prisma.claudePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    buildPlan: Boolean(buildPlan),
    buildAgent: Boolean(buildAgent),
    executionOs: Boolean(executionOs),
    sandbox: Boolean(sandbox),
    knowledgeGraph: Boolean(knowledgeGraph),
    claudePackage: Boolean(claude),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) {
    blockingIssues.push("Approved/Completed UAG Session");
  }

  const softWarnings: string[] = [];
  if (!prerequisites.buildPlan) softWarnings.push("Build Plan (optional enrichment)");
  if (!prerequisites.buildAgent) softWarnings.push("Build Agent (optional enrichment)");
  if (!prerequisites.executionOs) softWarnings.push("Execution OS (optional enrichment)");
  if (!prerequisites.sandbox) softWarnings.push("Execution Sandbox (optional enrichment)");
  if (!prerequisites.knowledgeGraph) softWarnings.push("Knowledge Graph (optional AI memory)");
  if (!prerequisites.claudePackage) softWarnings.push("Claude Package (optional AI memory)");

  return {
    prerequisites,
    blockingIssues,
    softWarnings,
    approvedSpec,
    approvedUag,
    buildPlan,
    buildAgent,
    executionOs,
    sandbox,
    knowledgeGraph,
    claude,
  };
}

export async function getCursorPackageOverview(
  projectId: string,
): Promise<CursorPackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.cursorPackageSession.findMany({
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
    current: currentRow ? parseSession(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as CursorPackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runCursorPackageGenerator(
  projectId: string,
): Promise<CursorPackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Cursor Package Generator.");
  }

  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Cursor Package Generator blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const { approvedSpec, approvedUag } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error(
      "Cursor Package requires Approved Project Specification only — never guess.",
    );
  }

  const latest = await prisma.cursorPackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseSession(latest.payload) : null;

  const session = createCursorPackageSession({
    id,
    version,
    previous,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: parseSpec(approvedSpec.payload),
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      buildPlan: prereq.buildPlan
        ? (JSON.parse(prereq.buildPlan.payload) as BuildPlanPayload)
        : null,
      buildAgent: prereq.buildAgent
        ? (JSON.parse(prereq.buildAgent.payload) as BuildAgentPayload)
        : null,
      executionOs: prereq.executionOs
        ? (JSON.parse(prereq.executionOs.payload) as ExecutionOsPayload)
        : null,
      sandbox: prereq.sandbox
        ? (JSON.parse(prereq.sandbox.payload) as SandboxPayload)
        : null,
      knowledgeGraph: prereq.knowledgeGraph
        ? (JSON.parse(prereq.knowledgeGraph.payload) as KnowledgeGraphPayload)
        : null,
      claudePackage: prereq.claude
        ? (JSON.parse(prereq.claude.payload) as ClaudePackagePayload)
        : null,
      previous,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.cursorPackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.cursorPackageSession.create({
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

export async function exportCursorPackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<CursorPackagePayload | null> {
  const row = await prisma.cursorPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("cursor_package", row.projectId);
  const next = applyCursorExport(parseSession(row.payload), format);
  await prisma.cursorPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionCursorPackage(
  sessionId: string,
  to: CursorPackageStatus,
): Promise<CursorPackagePayload | null> {
  const row = await prisma.cursorPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("cursor_package", row.projectId);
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
  const next = transitionCursorPackageStatus(session, to);
  await prisma.cursorPackageSession.update({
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

export async function commentCursorPackage(
  sessionId: string,
  body: string,
): Promise<CursorPackagePayload | null> {
  const row = await prisma.cursorPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("cursor_package", row.projectId);
  const session = parseSession(row.payload);
  const next: CursorPackagePayload = {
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
  await prisma.cursorPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
