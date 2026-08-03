import { loadBlueprint } from "@/lib/brain/persist";
import { prisma } from "@/lib/db";
import {
  createProposalVersion,
  ensureProposalFromBlueprint,
  getProposalSnapshot,
} from "@/lib/proposal/service";
import type { ProposalSectionData, ProposalSnapshot } from "@/lib/proposal/types";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { ProductPreviewPayload } from "@/lib/product-preview/types";
import {
  applyNegotiationAction,
  commercialToPricingEngineResult,
  createCommercialWorkspace,
  moveMilestoneWeek,
  negotiateCommercial,
  setPaymentPlan,
  toggleScopeItem,
} from "./workspace";
import {
  decodeCommercialWorkspace,
  upsertCommercialInSections,
} from "./persist";
import type {
  CommercialWorkspace,
  NegotiationSuggestion,
  PaymentPlanId,
} from "./types";

function parsePreview(raw: string | null): ProductPreviewPayload | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ProductPreviewPayload;
  } catch {
    return null;
  }
}

async function loadApprovedApp(projectId: string): Promise<ProductAppSpec | null> {
  const session = await prisma.productPreviewSession.findFirst({
    where: { projectId, status: "approved" },
    orderBy: { version: "desc" },
  });
  const payload = parsePreview(session?.payload ?? null);
  return payload?.app ?? null;
}

function refreshFixedPriceSection(
  sections: ProposalSectionData[],
  workspace: CommercialWorkspace,
): ProposalSectionData[] {
  return sections.map((section) => {
    if (section.key !== "fixed_price") return section;
    return {
      ...section,
      content: {
        ...section.content,
        headline: new Intl.NumberFormat("en-EU", {
          style: "currency",
          currency: workspace.currency,
          maximumFractionDigits: 0,
        }).format(workspace.total),
        table: workspace.lineItems
          .filter((i) => i.included)
          .slice(0, 16)
          .map((i) => ({
            label: i.label,
            value: new Intl.NumberFormat("en-EU", {
              style: "currency",
              currency: workspace.currency,
              maximumFractionDigits: 0,
            }).format(i.amount),
          })),
        paragraphs: [
          "Transparent commercial breakdown from AI Commercial Intelligence. Every line is explained; scope edits recalculate instantly.",
          ...(section.content.paragraphs ?? []).slice(0, 2),
        ],
      },
    };
  });
}

export type CommercialProposalBundle = {
  proposal: ProposalSnapshot;
  workspace: CommercialWorkspace;
};

export async function ensureCommercialProposal(
  projectId: string,
): Promise<CommercialProposalBundle> {
  const { assertPreviewApproved } = await import(
    "@/lib/product-preview/actions"
  );
  await assertPreviewApproved(projectId);

  const proposal = await ensureProposalFromBlueprint(projectId);
  const existing = decodeCommercialWorkspace(proposal.sections);
  if (existing) {
    return { proposal, workspace: existing };
  }

  const blueprint = await loadBlueprint(projectId);
  if (!blueprint) throw new Error("Blueprint required for commercial analysis.");
  const app = await loadApprovedApp(projectId);
  const workspace = createCommercialWorkspace({ blueprint, app });

  const sections = refreshFixedPriceSection(
    upsertCommercialInSections(
      proposal.sections as ProposalSectionData[],
      workspace,
    ),
    workspace,
  );
  const pricing = commercialToPricingEngineResult(workspace);
  const next = await createProposalVersion({
    proposalId: proposal.id,
    sections,
    pricing,
    changeNote: "AI Commercial Intelligence — initial analysis",
  });

  return {
    proposal: next,
    workspace: decodeCommercialWorkspace(next.sections) ?? workspace,
  };
}

async function persistWorkspace(
  proposalId: string,
  workspace: CommercialWorkspace,
  changeNote: string,
): Promise<CommercialProposalBundle> {
  const current = await getProposalSnapshot(proposalId);
  if (["accepted", "rejected", "expired"].includes(current.status)) {
    throw new Error("Proposal is locked.");
  }

  const sections = refreshFixedPriceSection(
    upsertCommercialInSections(
      current.sections as ProposalSectionData[],
      workspace,
    ),
    workspace,
  );
  const pricing = commercialToPricingEngineResult(workspace);
  const next = await createProposalVersion({
    proposalId,
    sections,
    pricing,
    changeNote,
  });

  return {
    proposal: next,
    workspace: decodeCommercialWorkspace(next.sections) ?? workspace,
  };
}

export async function commercialToggleScope(input: {
  proposalId: string;
  itemId: string;
  included: boolean;
}) {
  const current = await getProposalSnapshot(input.proposalId);
  const workspace = decodeCommercialWorkspace(current.sections);
  if (!workspace) throw new Error("Commercial workspace missing.");
  const next = toggleScopeItem(workspace, input.itemId, input.included);
  if (next.version === workspace.version) return { proposal: current, workspace };
  return persistWorkspace(
    input.proposalId,
    next,
    `Scope ${input.included ? "include" : "remove"}: ${input.itemId}`,
  );
}

export async function commercialSetPaymentPlan(input: {
  proposalId: string;
  plan: PaymentPlanId;
}) {
  const current = await getProposalSnapshot(input.proposalId);
  const workspace = decodeCommercialWorkspace(current.sections);
  if (!workspace) throw new Error("Commercial workspace missing.");
  const next = setPaymentPlan(workspace, input.plan);
  return persistWorkspace(
    input.proposalId,
    next,
    `Payment plan: ${input.plan}`,
  );
}

export async function commercialMoveMilestone(input: {
  proposalId: string;
  milestoneId: string;
  week: number;
}) {
  const current = await getProposalSnapshot(input.proposalId);
  const workspace = decodeCommercialWorkspace(current.sections);
  if (!workspace) throw new Error("Commercial workspace missing.");
  const next = moveMilestoneWeek(workspace, input.milestoneId, input.week);
  return persistWorkspace(
    input.proposalId,
    next,
    `Milestone ${input.milestoneId} → week ${input.week}`,
  );
}

export async function commercialNegotiate(input: {
  proposalId: string;
  message: string;
}) {
  const current = await getProposalSnapshot(input.proposalId);
  const workspace = decodeCommercialWorkspace(current.sections);
  if (!workspace) throw new Error("Commercial workspace missing.");
  const next = negotiateCommercial(workspace, input.message);
  return persistWorkspace(
    input.proposalId,
    next,
    `Negotiation: ${input.message.slice(0, 80)}`,
  );
}

export async function commercialApplyNegotiation(input: {
  proposalId: string;
  action: NegotiationSuggestion["action"];
}) {
  const current = await getProposalSnapshot(input.proposalId);
  const workspace = decodeCommercialWorkspace(current.sections);
  if (!workspace) throw new Error("Commercial workspace missing.");
  const next = applyNegotiationAction(workspace, input.action);
  return persistWorkspace(
    input.proposalId,
    next,
    `Applied negotiation: ${input.action}`,
  );
}

export async function listCommercialVersions(proposalId: string) {
  const versions = await prisma.proposalVersion.findMany({
    where: { proposalId },
    orderBy: { versionNumber: "desc" },
    select: {
      id: true,
      versionNumber: true,
      changeNote: true,
      createdAt: true,
      pricing: { select: { total: true, currency: true, subtotal: true } },
    },
  });
  return versions.map((v) => ({
    id: v.id,
    versionNumber: v.versionNumber,
    changeNote: v.changeNote,
    createdAt: v.createdAt.toISOString(),
    total: v.pricing?.total ?? null,
    currency: v.pricing?.currency ?? null,
    subtotal: v.pricing?.subtotal ?? null,
  }));
}

export async function getCommercialVersionBundle(
  proposalId: string,
  versionNumber: number,
): Promise<CommercialProposalBundle> {
  const proposal = await getProposalSnapshot(proposalId, versionNumber);
  const workspace = decodeCommercialWorkspace(proposal.sections);
  if (!workspace) throw new Error("Commercial workspace missing on this version.");
  return { proposal, workspace };
}
