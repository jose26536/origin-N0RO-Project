"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyClaudeExport,
  createClaudePackageSession,
  type ClaudePackageOverview,
  type ClaudePackagePayload,
  type ClaudePackageStatus,
} from "@/lib/claude-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("claude_package", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): ClaudePackagePayload {
  return JSON.parse(raw) as ClaudePackagePayload;
}

async function loadPrereq(projectId: string) {
  const approvedSpec = await prisma.projectAssemblySession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const approvedUag = await prisma.universalArtifactSession.findFirst({
    where: { projectId, status: { in: ["completed", "approved"] } },
    orderBy: { version: "desc" },
  });
  const blockingIssues: string[] = [];
  if (!approvedSpec) blockingIssues.push("Approved/Completed Project Specification");
  if (!approvedUag) blockingIssues.push("Approved/Completed UAG Session");
  return {
    prerequisites: {
      projectSpecification: Boolean(approvedSpec),
      uag: Boolean(approvedUag),
    },
    blockingIssues,
    approvedSpec,
    approvedUag,
  };
}

export async function getClaudePackageOverview(
  projectId: string,
): Promise<ClaudePackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrereq(projectId);
  const rows = await prisma.claudePackageSession.findMany({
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
      status: r.status as ClaudePackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runClaudePackageGenerator(
  projectId: string,
): Promise<ClaudePackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrereq(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Claude Package blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const { approvedSpec, approvedUag } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required.");
  }
  const latest = await prisma.claudePackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const session = createClaudePackageSession({
    id,
    version,
    previous: latest ? parse(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });
  if (latest && latest.status !== "archived") {
    await prisma.claudePackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }
  await prisma.claudePackageSession.create({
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

export async function exportClaudePackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<ClaudePackagePayload | null> {
  const row = await prisma.claudePackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("claude_package", row.projectId);
  const next = applyClaudeExport(parse(row.payload), format);
  await prisma.claudePackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}
