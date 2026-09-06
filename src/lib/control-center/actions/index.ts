"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { CursorPackagePayload } from "@/lib/cursor-package";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { GitHubPackagePayload } from "@/lib/github-package";
import type { OrchestratorPayload } from "@/lib/package-orchestrator";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyControlCenterExport,
  createControlCenterSession,
  type ControlCenterOverview,
  type ControlCenterPayload,
  type ControlCenterStatus,
} from "@/lib/control-center";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("control_center", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): ControlCenterPayload {
  return JSON.parse(raw) as ControlCenterPayload;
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

  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
    cursorPackage: Boolean(cursor),
    claudePackage: Boolean(claude),
    githubPackage: Boolean(github),
    orchestrator: Boolean(orchestrator),
  };

  // Soft prerequisites: Spec + UAG required; workers optional but reported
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
    cursor,
    claude,
    github,
    orchestrator,
  };
}

export async function getControlCenterOverview(
  projectId: string,
): Promise<ControlCenterOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.controlCenterSession.findMany({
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
      status: r.status as ControlCenterStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function refreshControlCenter(
  projectId: string,
): Promise<ControlCenterPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Control Center blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const { approvedSpec, approvedUag, cursor, claude, github, orchestrator } =
    prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required.");
  }

  const latest = await prisma.controlCenterSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();

  const session = createControlCenterSession({
    id,
    version,
    previous: latest ? parse(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: JSON.parse(
        approvedSpec.payload,
      ) as ProjectAssemblyPayload,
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
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.controlCenterSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.controlCenterSession.create({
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

export async function exportControlCenterSession(
  sessionId: string,
  format: ExportFormat,
): Promise<ControlCenterPayload | null> {
  const row = await prisma.controlCenterSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("control_center", row.projectId);
  const next = applyControlCenterExport(parse(row.payload), format);
  await prisma.controlCenterSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}
