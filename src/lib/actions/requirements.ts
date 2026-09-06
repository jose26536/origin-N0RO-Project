"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import { getIntelligence } from "@/lib/actions/intelligence";
import {
  applyIntelligenceToPackage,
  ingestRequirementsPackage,
  reenrichRequirementsPackage,
  type RequirementsOverview,
  type RequirementsPackagePayload,
} from "@/lib/requirements";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("requirements", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parsePayload(raw: string): RequirementsPackagePayload {
  const pkg = JSON.parse(raw) as RequirementsPackagePayload;
  if (!pkg.intelligence) {
    // Backfill intelligence for packages created before SPRINT_02
    try {
      return applyIntelligenceToPackage({
        ...pkg,
        functional: pkg.functional ?? [],
        nonFunctional: pkg.nonFunctional ?? [],
      });
    } catch {
      return { ...pkg, intelligence: null };
    }
  }
  return pkg;
}

export async function getRequirementsOverview(
  projectId: string,
): Promise<RequirementsOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const rows = await prisma.requirementsPackage.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  const currentRow =
    rows.find((r) => r.status !== "archived") ?? rows[0] ?? null;

  return {
    projectId,
    startupName: blueprint.startupName,
    current: currentRow ? parsePayload(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as RequirementsPackagePayload["status"],
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function generateRequirementsPackage(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<RequirementsPackagePayload | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const intelligence = await getIntelligence(projectId);

  const latest = await prisma.requirementsPackage.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (
    !options?.forceNew &&
    latest &&
    latest.status === "draft"
  ) {
    // Re-ingest into the same draft version (refresh content)
    const previous = parsePayload(latest.payload);
    const refreshed = ingestRequirementsPackage({
      id: latest.id,
      projectId,
      version: latest.version,
      blueprint,
      intelligence,
      previous,
    });
    refreshed.history = [
      ...previous.history,
      {
        id: crypto.randomUUID(),
        action: "regenerated" as const,
        note: `Re-ingested draft v${latest.version}`,
        createdAt: new Date().toISOString(),
      },
    ].slice(-50);

    await prisma.requirementsPackage.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(refreshed),
        blueprintVersion: refreshed.blueprintVersion,
        intelligenceVersion: refreshed.intelligenceVersion,
      },
    });
    return refreshed;
  }

  if (latest && latest.status === "approved") {
    await prisma.requirementsPackage.update({
      where: { id: latest.id },
      data: { status: "archived" },
    });
  } else if (latest && latest.status === "draft" && options?.forceNew) {
    await prisma.requirementsPackage.update({
      where: { id: latest.id },
      data: { status: "archived" },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parsePayload(latest.payload) : null;
  const pkg = ingestRequirementsPackage({
    id,
    projectId,
    version,
    blueprint,
    intelligence,
    previous,
  });

  await prisma.requirementsPackage.create({
    data: {
      id: pkg.id,
      projectId,
      version: pkg.version,
      status: pkg.status,
      blueprintVersion: pkg.blueprintVersion,
      intelligenceVersion: pkg.intelligenceVersion,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

/**
 * SPRINT_02: re-enrich from stored package requirements only (no Blueprint re-fetch).
 * Always creates a new version with enrichment diff notes.
 */
export async function enrichRequirementsPackage(
  projectId: string,
): Promise<RequirementsPackagePayload | null> {
  const latest = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: { not: "archived" } },
    orderBy: { version: "desc" },
  });
  if (!latest) {
    // Fall back to full generate if nothing exists yet
    return generateRequirementsPackage(projectId);
  }

  const previous = parsePayload(latest.payload);
  if (latest.status === "approved" || latest.status === "draft") {
    await prisma.requirementsPackage.update({
      where: { id: latest.id },
      data: { status: "archived" },
    });
  }

  const version = latest.version + 1;
  const id = crypto.randomUUID();
  const pkg = reenrichRequirementsPackage(previous, { id, version });

  await prisma.requirementsPackage.create({
    data: {
      id: pkg.id,
      projectId,
      version: pkg.version,
      status: pkg.status,
      blueprintVersion: pkg.blueprintVersion,
      intelligenceVersion: pkg.intelligenceVersion,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function approveRequirementsPackage(
  packageId: string,
): Promise<RequirementsPackagePayload | null> {
  const row = await prisma.requirementsPackage.findUnique({
    where: { id: packageId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("requirements", row.projectId);

  const pkg = parsePayload(row.payload);
  if (pkg.traceability.defectCount > 0) {
    throw new Error(
      `Cannot approve: ${pkg.traceability.defectCount} requirement(s) lack complete Blueprint + Intelligence traceability.`,
    );
  }

  await prisma.requirementsPackage.updateMany({
    where: {
      projectId: row.projectId,
      status: "approved",
      NOT: { id: packageId },
    },
    data: { status: "archived" },
  });

  const approvedAt = new Date();
  pkg.status = "approved";
  pkg.approvedAt = approvedAt.toISOString();
  pkg.updatedAt = approvedAt.toISOString();
  pkg.history = [
    ...pkg.history,
    {
      id: crypto.randomUUID(),
      action: "approved" as const,
      note: `Approved requirements package v${pkg.version}`,
      createdAt: approvedAt.toISOString(),
    },
  ].slice(-50);

  await prisma.requirementsPackage.update({
    where: { id: packageId },
    data: {
      status: "approved",
      approvedAt,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function archiveRequirementsPackage(
  packageId: string,
): Promise<RequirementsPackagePayload | null> {
  const row = await prisma.requirementsPackage.findUnique({
    where: { id: packageId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("requirements", row.projectId);

  const pkg = parsePayload(row.payload);
  pkg.status = "archived";
  pkg.updatedAt = new Date().toISOString();
  pkg.history = [
    ...pkg.history,
    {
      id: crypto.randomUUID(),
      action: "archived" as const,
      note: `Archived requirements package v${pkg.version}`,
      createdAt: pkg.updatedAt,
    },
  ].slice(-50);

  await prisma.requirementsPackage.update({
    where: { id: packageId },
    data: {
      status: "archived",
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}
