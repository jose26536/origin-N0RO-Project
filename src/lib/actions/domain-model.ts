"use server";
import { requireCustomerBrainMode } from "@/lib/auth/guards";

import { prisma } from "@/lib/db";
import { loadBlueprint as loadBlueprintUnchecked } from "@/lib/brain/persist";
import {
  applyIntelligenceToPackage,
  type RequirementsPackagePayload,
} from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import {
  buildDomainModelPackage,
  type DomainModelOverview,
  type DomainModelPackagePayload,
} from "@/lib/domain-model";

async function loadBlueprint(projectId: string) {
  await requireCustomerBrainMode("domain_model", projectId);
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

function parseDomain(raw: string): DomainModelPackagePayload {
  return JSON.parse(raw) as DomainModelPackagePayload;
}

export async function getDomainModelOverview(
  projectId: string,
): Promise<DomainModelOverview | null> {
  const blueprint = await loadBlueprint(projectId);
  if (!blueprint?.business) return null;

  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  const rows = await prisma.domainModelPackage.findMany({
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
    requirementsStatus:
      (approvedReq?.status as DomainModelOverview["requirementsStatus"]) ??
      null,
    useCasesPackageId: approvedUc?.id ?? null,
    useCasesPackageVersion: approvedUc?.version ?? null,
    useCasesStatus:
      (approvedUc?.status as DomainModelOverview["useCasesStatus"]) ?? null,
    current: currentRow ? parseDomain(currentRow.payload) : null,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      status: r.status as DomainModelPackagePayload["status"],
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt?.toISOString() ?? null,
    })),
  };
}

export async function generateDomainModelPackage(
  projectId: string,
  options?: { forceNew?: boolean },
): Promise<DomainModelPackagePayload> {
  const approvedReq = await prisma.requirementsPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const approvedUc = await prisma.useCasesPackage.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });

  if (!approvedReq || !approvedUc) {
    throw new Error(
      "Domain Model Engine requires approved Requirements and Use Cases packages.",
    );
  }

  const requirements = parseRequirements(approvedReq.payload);
  const useCases = parseUseCases(approvedUc.payload);

  const latest = await prisma.domainModelPackage.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
  });

  if (!options?.forceNew && latest && latest.status === "draft") {
    const previous = parseDomain(latest.payload);
    const refreshed = buildDomainModelPackage({
      id: latest.id,
      projectId,
      version: latest.version,
      requirements,
      useCases,
      previous,
    });
    refreshed.history = [
      ...previous.history,
      {
        id: crypto.randomUUID(),
        action: "regenerated" as const,
        note: `Rebuilt draft v${latest.version}`,
        createdAt: new Date().toISOString(),
      },
    ].slice(-50);

    await prisma.domainModelPackage.update({
      where: { id: latest.id },
      data: {
        payload: JSON.stringify(refreshed),
        requirementsPackageId: requirements.id,
        requirementsPackageVersion: requirements.version,
        useCasesPackageId: useCases.id,
        useCasesPackageVersion: useCases.version,
      },
    });
    return refreshed;
  }

  if (latest && latest.status !== "archived") {
    await prisma.domainModelPackage.update({
      where: { id: latest.id },
      data: { status: "archived" },
    });
  }

  const version = (latest?.version ?? 0) + 1;
  const id = crypto.randomUUID();
  const previous = latest ? parseDomain(latest.payload) : null;
  const pkg = buildDomainModelPackage({
    id,
    projectId,
    version,
    requirements,
    useCases,
    previous,
  });

  await prisma.domainModelPackage.create({
    data: {
      id: pkg.id,
      projectId,
      version: pkg.version,
      status: pkg.status,
      requirementsPackageId: pkg.requirementsPackageId,
      requirementsPackageVersion: pkg.requirementsPackageVersion,
      useCasesPackageId: pkg.useCasesPackageId,
      useCasesPackageVersion: pkg.useCasesPackageVersion,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function approveDomainModelPackage(
  packageId: string,
): Promise<DomainModelPackagePayload | null> {
  const row = await prisma.domainModelPackage.findUnique({
    where: { id: packageId },
  });
  if (!row) return null;
  await requireCustomerBrainMode("domain_model", row.projectId);

  const pkg = parseDomain(row.payload);
  const errors = pkg.validation.filter((v) => v.severity === "error");
  if (errors.length > 0) {
    throw new Error(
      `Cannot approve: ${errors.length} validation error(s) remain.`,
    );
  }

  await prisma.domainModelPackage.updateMany({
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
      note: `Approved Domain Model Package v${pkg.version}`,
      createdAt: approvedAt.toISOString(),
    },
  ].slice(-50);

  await prisma.domainModelPackage.update({
    where: { id: packageId },
    data: {
      status: "approved",
      approvedAt,
      payload: JSON.stringify(pkg),
    },
  });

  return pkg;
}

export async function commentDomainModelPackage(
  packageId: string,
  body: string,
): Promise<DomainModelPackagePayload | null> {
  const row = await prisma.domainModelPackage.findUnique({
    where: { id: packageId },
  });
  if (!row || !body.trim()) return null;
  const pkg = parseDomain(row.payload);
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

  await prisma.domainModelPackage.update({
    where: { id: packageId },
    data: { payload: JSON.stringify(pkg) },
  });
  return pkg;
}
