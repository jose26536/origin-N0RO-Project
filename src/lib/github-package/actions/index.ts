"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { ExportFormat } from "@/lib/universal-artifact-generator";
import {
  applyGitHubExport,
  createGitHubPackageSession,
  type GitHubPackageOverview,
  type GitHubPackagePayload,
  type GitHubPackageStatus,
} from "@/lib/github-package";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("github_package", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parse(raw: string): GitHubPackagePayload {
  return JSON.parse(raw) as GitHubPackagePayload;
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

export async function getGitHubPackageOverview(
  projectId: string,
): Promise<GitHubPackageOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;
  const prereq = await loadPrereq(projectId);
  const rows = await prisma.githubPackageSession.findMany({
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
      status: r.status as GitHubPackageStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function runGitHubPackageGenerator(
  projectId: string,
): Promise<GitHubPackagePayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) throw new Error("Blueprint is required.");
  const prereq = await loadPrereq(projectId);
  if (prereq.blockingIssues.length) {
    throw new Error(
      `GitHub Package blocked. Missing: ${prereq.blockingIssues.join(", ")}`,
    );
  }
  const { approvedSpec, approvedUag } = prereq;
  if (!approvedSpec || !approvedUag) {
    throw new Error("Approved Project Specification required.");
  }
  const latest = await prisma.githubPackageSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const session = createGitHubPackageSession({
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
    await prisma.githubPackageSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }
  await prisma.githubPackageSession.create({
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

export async function exportGitHubPackageSession(
  sessionId: string,
  format: ExportFormat,
): Promise<GitHubPackagePayload | null> {
  const row = await prisma.githubPackageSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("github_package", row.projectId);
  const next = applyGitHubExport(parse(row.payload), format);
  await prisma.githubPackageSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}
