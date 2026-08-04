import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { loadBlueprint } from "@/lib/brain/persist";
import { generateProposalDocument } from "./generator";
import { recalculateFromSubtotal } from "./pricing-engine";
import type {
  PricingEngineResult,
  ProposalListItem,
  ProposalSectionContent,
  ProposalSectionData,
  ProposalSectionKey,
  ProposalSnapshot,
  ProposalStatus,
} from "./types";

function encode<T>(value: T): string {
  return JSON.stringify(value);
}

function decode<T>(value: string): T {
  return JSON.parse(value) as T;
}

function publicToken(): string {
  return randomBytes(24).toString("hex");
}

function mapPricing(row: {
  currency: string;
  featureCount: number;
  complexityScore: number;
  integrationCount: number;
  aiModuleCount: number;
  platformCount: number;
  timelineFactor: number;
  riskLevel: string;
  breakdown: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  depositPercent: number;
  depositAmount: number;
  remainingBalance: number;
  total: number;
}): PricingEngineResult {
  return {
    currency: row.currency,
    featureCount: row.featureCount,
    complexityScore: row.complexityScore,
    integrationCount: row.integrationCount,
    aiModuleCount: row.aiModuleCount,
    platformCount: row.platformCount,
    timelineFactor: row.timelineFactor,
    riskLevel: row.riskLevel as PricingEngineResult["riskLevel"],
    breakdown: decode(row.breakdown),
    subtotal: row.subtotal,
    taxRate: row.taxRate,
    taxAmount: row.taxAmount,
    depositPercent: row.depositPercent,
    depositAmount: row.depositAmount,
    remainingBalance: row.remainingBalance,
    total: row.total,
  };
}

async function writeVersion(params: {
  proposalId: string;
  versionNumber: number;
  changeNote?: string;
  sections: ProposalSectionData[];
  pricing: PricingEngineResult;
}) {
  const version = await prisma.proposalVersion.create({
    data: {
      proposalId: params.proposalId,
      versionNumber: params.versionNumber,
      changeNote: params.changeNote,
      sections: {
        create: params.sections.map((section) => ({
          key: section.key,
          title: section.title,
          sortOrder: section.sortOrder,
          content: encode(section.content),
        })),
      },
      pricing: {
        create: {
          currency: params.pricing.currency,
          featureCount: params.pricing.featureCount,
          complexityScore: params.pricing.complexityScore,
          integrationCount: params.pricing.integrationCount,
          aiModuleCount: params.pricing.aiModuleCount,
          platformCount: params.pricing.platformCount,
          timelineFactor: params.pricing.timelineFactor,
          riskLevel: params.pricing.riskLevel,
          breakdown: encode(params.pricing.breakdown),
          subtotal: params.pricing.subtotal,
          taxRate: params.pricing.taxRate,
          taxAmount: params.pricing.taxAmount,
          depositPercent: params.pricing.depositPercent,
          depositAmount: params.pricing.depositAmount,
          remainingBalance: params.pricing.remainingBalance,
          total: params.pricing.total,
        },
      },
    },
    include: {
      sections: { orderBy: { sortOrder: "asc" } },
      pricing: true,
    },
  });

  return version;
}

export async function ensureProposalFromBlueprint(projectId: string) {
  const existing = await prisma.proposal.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    return getProposalSnapshot(existing.id);
  }

  const blueprint = await loadBlueprint(projectId);
  // Project status advances past blueprint_ready (preview_ready → preview_approved →
  // building). Gate on blueprint artifacts, not the exact status string.
  if (
    !blueprint?.business ||
    !blueprint.technical ||
    !blueprint.architecture
  ) {
    throw new Error("Blueprint must be ready before generating a proposal.");
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { user: true },
  });
  if (!project) {
    throw new Error("Project not found.");
  }

  const document = generateProposalDocument(blueprint);

  const proposal = await prisma.$transaction(async (tx) => {
    const created = await tx.proposal.create({
      data: {
        projectId,
        publicToken: publicToken(),
        status: "draft",
        title: document.title,
        customerEmail: project.user?.email ?? null,
        currentVersion: 1,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      },
    });

    await tx.proposalStatusHistory.create({
      data: {
        proposalId: created.id,
        fromStatus: null,
        toStatus: "draft",
        note: "Proposal generated from Blueprint",
        actor: "proposal-engine",
      },
    });

    return created;
  });

  await writeVersion({
    proposalId: proposal.id,
    versionNumber: 1,
    changeNote: "Initial proposal from Blueprint",
    sections: document.sections,
    pricing: document.pricing,
  });

  await prisma.proposal.update({
    where: { id: proposal.id },
    data: { status: "internal_review" },
  });

  await prisma.proposalStatusHistory.create({
    data: {
      proposalId: proposal.id,
      fromStatus: "draft",
      toStatus: "internal_review",
      note: "Queued for internal review",
      actor: "proposal-engine",
    },
  });

  return getProposalSnapshot(proposal.id);
}

export async function getProposalSnapshot(
  proposalId: string,
  versionNumber?: number,
): Promise<ProposalSnapshot> {
  const proposal = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: {
      project: true,
      invoices: { orderBy: { createdAt: "desc" }, take: 1 },
      versions: {
        where: versionNumber ? { versionNumber } : undefined,
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: {
          sections: { orderBy: { sortOrder: "asc" } },
          pricing: true,
        },
      },
    },
  });

  if (!proposal) {
    throw new Error("Proposal not found.");
  }

  const version = proposal.versions[0];
  if (!version?.pricing) {
    throw new Error("Proposal not found.");
  }

  const pricingRow = version.pricing;
  const pricing = mapPricing(pricingRow);

  return {
    id: proposal.id,
    projectId: proposal.projectId,
    publicToken: proposal.publicToken,
    status: proposal.status as ProposalStatus,
    title: proposal.title,
    customerEmail: proposal.customerEmail,
    currentVersion: proposal.currentVersion,
    startupName: proposal.project.startupName || "Untitled Startup",
    sentAt: proposal.sentAt?.toISOString() ?? null,
    acceptedAt: proposal.acceptedAt?.toISOString() ?? null,
    rejectedAt: proposal.rejectedAt?.toISOString() ?? null,
    expiresAt: proposal.expiresAt?.toISOString() ?? null,
    versionId: version.id,
    sections: version.sections.map((section) => ({
      key: section.key as ProposalSectionKey,
      title: section.title,
      sortOrder: section.sortOrder,
      content: decode<ProposalSectionContent>(section.content),
    })),
    pricing,
    invoice: proposal.invoices[0]
      ? {
          id: proposal.invoices[0].id,
          amount: proposal.invoices[0].amount,
          currency: proposal.invoices[0].currency,
          status: proposal.invoices[0].status,
          readyForCheckout: proposal.invoices[0].readyForCheckout,
        }
      : null,
  };
}

export async function getProposalByToken(
  token: string,
): Promise<ProposalSnapshot> {
  const proposal = await prisma.proposal.findUnique({
    where: { publicToken: token },
  });
  if (!proposal) {
    throw new Error("Proposal not found.");
  }
  return getProposalSnapshot(proposal.id);
}

export async function listProposals(): Promise<ProposalListItem[]> {
  const rows = await prisma.proposal.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      project: true,
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: { pricing: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    status: row.status as ProposalStatus,
    currentVersion: row.currentVersion,
    startupName: row.project.startupName || "Untitled Startup",
    customerEmail: row.customerEmail,
    total: row.versions[0]?.pricing?.total ?? null,
    currency: row.versions[0]?.pricing?.currency ?? null,
    updatedAt: row.updatedAt.toISOString(),
    publicToken: row.publicToken,
  }));
}

export async function createProposalVersion(params: {
  proposalId: string;
  sections: ProposalSectionData[];
  pricing: PricingEngineResult;
  changeNote?: string;
}) {
  const proposal = await prisma.proposal.findUnique({
    where: { id: params.proposalId },
  });
  if (!proposal) {
    throw new Error("Proposal not found.");
  }

  const nextVersion = proposal.currentVersion + 1;

  await writeVersion({
    proposalId: params.proposalId,
    versionNumber: nextVersion,
    changeNote: params.changeNote ?? `Proposal V${nextVersion}`,
    sections: params.sections,
    pricing: params.pricing,
  });

  await prisma.proposal.update({
    where: { id: params.proposalId },
    data: {
      currentVersion: nextVersion,
      title: params.sections[0]
        ? proposal.title
        : proposal.title,
    },
  });

  return getProposalSnapshot(params.proposalId);
}

export async function saveProposalEdits(params: {
  proposalId: string;
  sections: Array<{
    key: string;
    title: string;
    content: ProposalSectionContent;
  }>;
  pricingOverrides?: {
    subtotal?: number;
    taxRate?: number;
    depositPercent?: number;
  };
  changeNote?: string;
}) {
  const current = await getProposalSnapshot(params.proposalId);
  const pricing = recalculateFromSubtotal({
    subtotal: params.pricingOverrides?.subtotal ?? current.pricing.subtotal,
    taxRate: params.pricingOverrides?.taxRate ?? current.pricing.taxRate,
    depositPercent:
      params.pricingOverrides?.depositPercent ?? current.pricing.depositPercent,
    currency: current.pricing.currency,
    meta: {
      featureCount: current.pricing.featureCount,
      complexityScore: current.pricing.complexityScore,
      integrationCount: current.pricing.integrationCount,
      aiModuleCount: current.pricing.aiModuleCount,
      platformCount: current.pricing.platformCount,
      timelineFactor: current.pricing.timelineFactor,
      riskLevel: current.pricing.riskLevel,
      breakdown: current.pricing.breakdown,
    },
  });

  // Keep fixed_price section metrics in sync with engine output
  const sections: ProposalSectionData[] = params.sections.map((section, index) => {
    if (section.key === "fixed_price") {
      return {
        key: "fixed_price",
        title: section.title,
        sortOrder: index + 1,
        content: {
          ...section.content,
          headline: new Intl.NumberFormat("en-EU", {
            style: "currency",
            currency: pricing.currency,
            maximumFractionDigits: 0,
          }).format(pricing.total),
          metrics: [
            {
              label: "Subtotal",
              value: new Intl.NumberFormat("en-EU", {
                style: "currency",
                currency: pricing.currency,
                maximumFractionDigits: 0,
              }).format(pricing.subtotal),
            },
            {
              label: `Tax (${Math.round(pricing.taxRate * 100)}%)`,
              value: new Intl.NumberFormat("en-EU", {
                style: "currency",
                currency: pricing.currency,
                maximumFractionDigits: 0,
              }).format(pricing.taxAmount),
            },
            {
              label: `Deposit (${Math.round(pricing.depositPercent * 100)}%)`,
              value: new Intl.NumberFormat("en-EU", {
                style: "currency",
                currency: pricing.currency,
                maximumFractionDigits: 0,
              }).format(pricing.depositAmount),
            },
            {
              label: "Remaining balance",
              value: new Intl.NumberFormat("en-EU", {
                style: "currency",
                currency: pricing.currency,
                maximumFractionDigits: 0,
              }).format(pricing.remainingBalance),
            },
            {
              label: "Total",
              value: new Intl.NumberFormat("en-EU", {
                style: "currency",
                currency: pricing.currency,
                maximumFractionDigits: 0,
              }).format(pricing.total),
            },
          ],
          groups: [
            {
              title: "Breakdown",
              items: pricing.breakdown.map(
                (row) =>
                  `${row.label}: ${new Intl.NumberFormat("en-EU", {
                    style: "currency",
                    currency: pricing.currency,
                    maximumFractionDigits: 0,
                  }).format(row.amount)}`,
              ),
            },
          ],
        },
      };
    }

    return {
      key: section.key as ProposalSectionKey,
      title: section.title,
      sortOrder: index + 1,
      content: section.content,
    };
  });

  return createProposalVersion({
    proposalId: params.proposalId,
    sections,
    pricing,
    changeNote: params.changeNote,
  });
}
