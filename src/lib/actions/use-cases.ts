"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import {
  applyIntelligenceToPackage,
  type RequirementsPackagePayload,
} from "@/lib/requirements";
import {
  buildUseCasesPackage,
  type UseCasesOverview,
  type UseCasesPackagePayload,
} from "@/lib/use-cases";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("use_cases", projectId);
  return loadBlueprintUnchecked(projectId);
}


function parseRequirements(raw: string): RequirementsPackagePayload {
  const pkg = JSON.parse(raw) as RequirementsPackagePayload;
  if (!pkg.intelligence) {
    try {
      return applyIntelligenceToPackage(pkg);
    } catch {
      return { ...pkg, intelligence: null };
    }
  }
  return pkg;
}

function parseUseCases(raw: string): UseCasesPackagePayload {
  return JSON.parse(raw) as UseCasesPackagePayload;
}

async function loadApprovedRequirements(projectId: string) {
  const approved = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  return approved;
}

export async function getUseCasesOverview(
  projectId: string,
): Promise<UseCasesOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const approvedReq = await loadApprovedRequirements(projectId);
  const rows = await prisma.useCasesPackage.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
  });
  const currentRow =
    rows.find((r) => r.status !== "archived") ?? rows[0] ?? null;

  return {
    projectId,
    startupName: blueprint.startupName,
    requirementsPackageId: approvedReq?.id ?? null,
    requirementsPackageVersion: approvedReq?.version ?? null,
    requirementsStatus: (approvedReq?.status as UseCasesOverview["requirementsStatus"]) ?? null,
    current: currentRow ? parseUseCases(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as UseCasesPackagePayload["status"],
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function generateUseCasesPackage(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<UseCasesPackagePayload> {
  const approvedReq = await loadApprovedRequirements(projectId);
  if (!approvedReq) {
    throw new Error(
      "Use Cases Engine requires an approved Requirements Package. Approve Requirements first.",
    );
  }

  const requirements = parseRequirements(approvedReq.payload);
  const latest = await prisma.useCasesPackage.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (!options?.forceNew && latest && latest.status === "draft") {
    const previous = parseUseCases(latest.payload);
    const refreshed = buildUseCasesPackage({
      id: latest.id,
      projectId,
      version: latest.version,
      requirements,
      previous,
    });
    refreshed.history = [
      ...previous.history,
      {
        id: crypto.randomUUID(),
        action: "regenerated" as const,
        note: `Rebuilt draft v${latest.version} from Requirements v${requirements.version}`,
        createdAt: new Date().toISOString(),
      },
    ].slice(-50);

    await prisma.useCasesPackage.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(refreshed),
        requirementsPackageId: requirements.id,
        requirementsPackageVersion: requirements.version,
      },
    });
    return refreshed;
  }

  if (latest && latest.status !== "archived") {
    await prisma.useCasesPackage.update({
      where: { id: latest.id },
      data: { status: "archived" },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseUseCases(latest.payload) : null;
  const pkg = buildUseCasesPackage({
    id,
    projectId,
    version,
    requirements,
    previous,
  });

  await prisma.useCasesPackage.create({
    data: {
      id: pkg.id,
      projectId,
      version: pkg.version,
      status: pkg.status,
      requirementsPackageId: pkg.requirementsPackageId,
      requirementsPackageVersion: pkg.requirementsPackageVersion,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function approveUseCasesPackage(
  packageId: string,
): Promise<UseCasesPackagePayload | null> {
  const row = await prisma.useCasesPackage.findUnique({ where: { id: packageId } });
  if (!row) return null;
  await requireCustomerBrainMode("use_cases", row.projectId);

  const pkg = parseUseCases(row.payload);
  if (pkg.coverage.uncoveredRequirementIds.length > 0) {
    throw new Error(
      `Cannot approve: ${pkg.coverage.uncoveredRequirementIds.length} functional requirement(s) lack use cases.`,
    );
  }

  const errors = pkg.validation.filter((v) => v.severity === "error");
  if (errors.length > 0) {
    throw new Error(
      `Cannot approve: ${errors.length} validation error(s) remain.`,
    );
  }

  await prisma.useCasesPackage.updateMany({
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
      note: `Approved Use Cases Package v${pkg.version}`,
      createdAt: approvedAt.toISOString(),
    },
  ].slice(-50);

  await prisma.useCasesPackage.update({
    where: { id: packageId },
    data: {
      status: "approved",
      approvedAt,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function archiveUseCasesPackage(
  packageId: string,
): Promise<UseCasesPackagePayload | null> {
  const row = await prisma.useCasesPackage.findUnique({ where: { id: packageId } });
  if (!row) return null;
  await requireCustomerBrainMode("use_cases", row.projectId);
  const pkg = parseUseCases(row.payload);
  pkg.status = "archived";
  pkg.updatedAt = new Date().toISOString();
  pkg.history = [
    ...pkg.history,
    {
      id: crypto.randomUUID(),
      action: "archived" as const,
      note: `Archived Use Cases Package v${pkg.version}`,
      createdAt: pkg.updatedAt,
    },
  ].slice(-50);

  await prisma.useCasesPackage.update({
    where: { id: packageId },
    data: { status: "archived", payload: JSON.stringify(pkg) },
  });
  return pkg;
}

export async function commentUseCasesPackage(
  packageId: string,
  body: string,
): Promise<UseCasesPackagePayload | null> {
  const row = await prisma.useCasesPackage.findUnique({ where: { id: packageId } });
  if (!row || !body.trim()) return null;
  const pkg = parseUseCases(row.payload);
  const createdAt = new Date().toISOString();
  pkg.comments = [
    { id: crypto.randomUUID(), body: body.trim(), createdAt },
    ...pkg.comments,
  ].slice(0, 100);
  pkg.history = [
    ...pkg.history,
    {
      id: crypto.randomUUID(),
      action: "commented" as const,
      note: body.trim().slice(0, 80),
      createdAt,
    },
  ].slice(-50);
  pkg.updatedAt = createdAt;

  await prisma.useCasesPackage.update({
    where: { id: packageId },
    data: { payload: JSON.stringify(pkg) },
  });
  return pkg;
}
