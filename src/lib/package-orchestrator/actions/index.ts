"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyOrchestratorExport,
  createOrchestratorSession,
  listPackages,
  transitionOrchestratorStatus,
  type OrchestratorOverview,
  type OrchestratorPayload,
  type OrchestratorSessionStatus,
} from "@/lib/package-orchestrator";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("package_orchestrator", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseOrch(raw: string): OrchestratorPayload {
  return JSON.parse(raw) as OrchestratorPayload;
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
  const prerequisites = {
    projectSpecification: Boolean(approvedSpec),
    uag: Boolean(approvedUag),
  };
  const blockingIssues: string[] = [];
  if (!prerequisites.projectSpecification) {
    blockingIssues.push("Approved/Completed Project Specification");
  }
  if (!prerequisites.uag) blockingIssues.push("Approved/Completed UAG Session");
  return { prerequisites, blockingIssues, approvedSpec, approvedUag };
}

export async function getOrchestratorOverview(
  projectId: string,
): Promise<OrchestratorOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrerequisites(projectId);
  const rows = await prisma.packageOrchestratorSession.findMany({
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
    registry: listPackages(),
    current: currentRow ? parseOrch(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as OrchestratorSessionStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runPackageOrchestrator(
  projectId: string,
): Promise<OrchestratorPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrerequisites(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `Package Orchestrator blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const { approvedSpec, approvedUag } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required. Never guess.");
  }

  const latest = await prisma.packageOrchestratorSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const session = createOrchestratorSession({
    id,
    version,
    previous: latest ? parseOrch(latest.payload) : null,
    inputs: {
      projectId,
      startupName: blueprint.startupName,
      projectSpecification: parseSpec(approvedSpec.payload),
      uagSessionId: approvedUag.id,
      uagSessionVersion: approvedUag.version,
      previous: latest ? parseOrch(latest.payload) : null,
    },
  });

  if (latest && latest.status !== "archived") {
    await prisma.packageOrchestratorSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.packageOrchestratorSession.create({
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

export async function exportOrchestratorSession(
  sessionId: string,
  format: ExportFormat,
): Promise<OrchestratorPayload | null> {
  const row = await prisma.packageOrchestratorSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("package_orchestrator", row.projectId);
  const next = applyOrchestratorExport(parseOrch(row.payload), format);
  await prisma.packageOrchestratorSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionOrchestrator(
  sessionId: string,
  to: OrchestratorSessionStatus,
): Promise<OrchestratorPayload | null> {
  const row = await prisma.packageOrchestratorSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("package_orchestrator", row.projectId);
  const session = parseOrch(row.payload);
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
  const next = transitionOrchestratorStatus(session, to);
  await prisma.packageOrchestratorSession.update({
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
