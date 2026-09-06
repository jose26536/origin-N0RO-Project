"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { assertTransition } from "@/lib/engineering/workflow";
import {
  applyExport,
  applyUagCreation,
  createEmptyUagSession,
  infrastructureSampleInstructions,
  type ExportFormat,
  type UagOverview,
  type UagSessionPayload,
  type UagSessionStatus,
} from "@/lib/universal-artifact-generator";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("universal_artifact", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseSession(raw: string): UagSessionPayload {
  return JSON.parse(raw) as UagSessionPayload;
}

export async function getUagOverview(
  projectId: string,
): Promise<UagOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const pg = await prisma.productGenerationSession.findFirst({
    where: {
      projectId,
      status: { in: ["completed", "approved", "draft", "running", "failed"] },
    },
    orderBy: { version: "desc" },
  });

  const rows = await prisma.universalArtifactSession.findMany({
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
    productGenerationSessionId: pg?.id ?? null,
    productGenerationVersion: pg?.version ?? null,
    productGenerationStatus: pg?.status ?? null,
    current: currentRow ? parseSession(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as UagSessionStatus,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function openUagSession(
  projectId: string,
): Promise<UagSessionPayload> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) {
    throw new Error("Blueprint is required for Universal Artifact Generator.");
  }

  const pg = await prisma.productGenerationSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  const latest = await prisma.universalArtifactSession.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (latest && latest.status !== "archived" && latest.status !== "superseded") {
    return parseSession(latest.payload);
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseSession(latest.payload) : null;
  const session = createEmptyUagSession({
    id,
    projectId,
    startupName: blueprint.startupName,
    version,
    productGenerationSessionId: pg?.id ?? null,
    productGenerationVersion: pg?.version ?? null,
    previous,
  });

  if (latest && latest.status !== "archived") {
    await prisma.universalArtifactSession.update({
      where: { id: latest.id },
      data: { status: "superseded" },
    });
  }

  await prisma.universalArtifactSession.create({
    data: {
      id,
      projectId,
      version,
      status: session.status,
      productGenerationSessionId: pg?.id ?? null,
      productGenerationVersion: pg?.version ?? null,
      payload: JSON.stringify(session),
    },
  });

  return session;
}

export async function runUagInfrastructureSample(
  sessionId: string,
): Promise<UagSessionPayload | null> {
  const row = await prisma.universalArtifactSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("universal_artifact", row.projectId);

  const current = parseSession(row.payload);
  const phase = "UAG Infrastructure";
  const next = applyUagCreation(current, {
    projectId: current.projectId,
    phase,
    generator: "uag",
    instructions: infrastructureSampleInstructions(phase),
  });

  await prisma.universalArtifactSession.update({
    where: { id: sessionId },
    data: {
      payload: JSON.stringify(next),
      status: next.status,
    },
  });
  return next;
}

export async function exportUagSession(
  sessionId: string,
  format: ExportFormat,
): Promise<UagSessionPayload | null> {
  const row = await prisma.universalArtifactSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("universal_artifact", row.projectId);
  const next = applyExport(parseSession(row.payload), format);
  await prisma.universalArtifactSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next), status: next.status },
  });
  return next;
}

export async function transitionUagSession(
  sessionId: string,
  to: UagSessionStatus,
): Promise<UagSessionPayload | null> {
  const row = await prisma.universalArtifactSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("universal_artifact", row.projectId);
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

  const now = new Date().toISOString();
  const next: UagSessionPayload = {
    ...session,
    status: to,
    approvedAt:
      to === "approved" || to === "completed" ? now : session.approvedAt,
    updatedAt: now,
    history: [
      ...session.history,
      {
        id: crypto.randomUUID(),
        action: to,
        note: `Session ${session.status} → ${to}`,
        createdAt: now,
      },
    ],
  };
  await prisma.universalArtifactSession.update({
    where: { id: sessionId },
    data: {
      payload: JSON.stringify(next),
      status: next.status,
      approvedAt:
        to === "approved" || to === "completed" ? new Date(now) : row.approvedAt,
    },
  });
  return next;
}

export async function commentUagSession(
  sessionId: string,
  body: string,
): Promise<UagSessionPayload | null> {
  const row = await prisma.universalArtifactSession.findUnique({
    where: { id: sessionId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("universal_artifact", row.projectId);
  const session = parseSession(row.payload);
  const next: UagSessionPayload = {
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
  await prisma.universalArtifactSession.update({
    where: { id: sessionId },
    data: { payload: JSON.stringify(next) },
  });
  return next;
}
