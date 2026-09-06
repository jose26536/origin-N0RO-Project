"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { KnowledgeGraphPayload } from "@/lib/knowledge-graph";
import type { SandboxPayload } from "@/lib/execution-sandbox";
import type { BuildAgentPayload } from "@/lib/build-agent";
import type { ExecutionOsPayload } from "@/lib/execution-os";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyAiFactoryExport,
  createAiFactorySession,
  transitionAiFactoryStatus,
  type AiFactoryOverview,
  type AiFactoryPayload,
  type AiFactoryStatus,
} from "@/lib/ai-factory";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("ai_factory", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): AiFactoryPayload {
  return JSON.parse(raw) as AiFactoryPayload;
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
  const cursor = await prisma.cursorPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "running"] } },
    orderBy: { version: "desc" },
  });
  const claude = await prisma.claudePackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const qa = await prisma.qaPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const github = await prisma.githubPackageSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const knowledgeGraph = await prisma.knowledgeGraphSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const sandbox = await prisma.executionSandboxSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved", "failed"] } },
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

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    cursorPackage: Boolean(cursor),
    claudePackage: Boolean(claude),
    qaPackage: Boolean(qa),
    githubPackage: Boolean(github),
    knowledgeGraph: Boolean(knowledgeGraph),
    sandbox: Boolean(sandbox),
    buildAgent: Boolean(buildAgent),
    executionOs: Boolean(executionOs),
  };

  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) {
    blockingIssues.push("Approved/Completed UAG Session");
  }
  if (!prerequisites.cursorPackage) {
    blockingIssues.push("Approved/Completed Cursor Package");
  }

  const softWarnings: string[] = [];
  if (!prerequisites.claudePackage) softWarnings.push("Claude Package (optional)");
  if (!prerequisites.qaPackage) softWarnings.push("QA Package (optional)");
  if (!prerequisites.githubPackage) softWarnings.push("GitHub Package (optional)");
  if (!prerequisites.knowledgeGraph) softWarnings.push("Knowledge Graph (optional coaching)");
  if (!prerequisites.sandbox) softWarnings.push("Execution Sandbox (optional)");
  if (!prerequisites.buildAgent) softWarnings.push("Build Agent (optional)");
  if (!prerequisites.executionOs) softWarnings.push("Execution OS (optional)");

  return {
    prerequisites,
    blockingIssues,
    softWarnings,
    approvedSpec,
    approvedUag,
    cursor,
    claude,
    qa,
    github,
    knowledgeGraph,
    sandbox,
    buildAgent,
    executionOs,
  };
}

export async function getAiFactoryOverview(
  projectId: string,
): Promise<AiFactoryOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.aiFactorySession.findMany({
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
      status: r.status as AiFactoryStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function launchAiFactory(
  projectId: string,
): Promise<AiFactoryPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for AI Factory Runtime.");
  }

  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `AI Factory blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }

  const { approvedSpec, approvedUag, cursor } = prereq;
  if (!approvedSpec || !approvedUag || !cursor) {
    throw new Error(
      "AI Factory requires Project Specification + UAG + Cursor Package.",
    );
  }

  const latest = await prisma.aiFactorySession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parse(latest.payload) : null;

  const session = createAiFactorySession({
    id,
    version,
    previous,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      cursorPackage: JSON.parse(cursor.payload) as CursorPackagePayload,
      claudePackage: prereq.claude
        ? (JSON.parse(prereq.claude.payload) as ClaudePackagePayload)
        : null,
      qaPackage: prereq.qa
        ? (JSON.parse(prereq.qa.payload) as QaPackagePayload)
        : null,
      githubPackage: prereq.github
        ? (JSON.parse(prereq.github.payload) as GitHubPackagePayload)
        : null,
      knowledgeGraph: prereq.knowledgeGraph
        ? (JSON.parse(prereq.knowledgeGraph.payload) as KnowledgeGraphPayload)
        : null,
      sandbox: prereq.sandbox
        ? (JSON.parse(prereq.sandbox.payload) as SandboxPayload)
        : null,
      buildAgent: prereq.buildAgent
        ? (JSON.parse(prereq.buildAgent.payload) as BuildAgentPayload)
        : null,
      executionOs: prereq.executionOs
        ? (JSON.parse(prereq.executionOs.payload) as ExecutionOsPayload)
        : null,
      previous,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.aiFactorySession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.aiFactorySession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      projectSpecificationId: approvedSpec.id,
      projectSpecificationVersion: approvedSpec.version,
      cursorPackageId: cursor.id,
      cursorPackageVersion: cursor.version,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function exportAiFactorySession(
  sessionId: string,
  format: ExportFormat,
): Promise<AiFactoryPayload | null> {
  const row = await prisma.aiFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("ai_factory", row.projectId);
  const next = applyAiFactoryExport(parse(row.payload), format);
  await prisma.aiFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionAiFactory(
  sessionId: string,
  to: AiFactoryStatus,
): Promise<AiFactoryPayload | null> {
  const row = await prisma.aiFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("ai_factory", row.projectId);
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
  const next = transitionAiFactoryStatus(session, to);
  await prisma.aiFactorySession.update({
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

export async function commentAiFactory(
  sessionId: string,
  body: string,
): Promise<AiFactoryPayload | null> {
  const row = await prisma.aiFactorySession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("ai_factory", row.projectId);
  const session = parse(row.payload);
  const next: AiFactoryPayload = {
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
  await prisma.aiFactorySession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
