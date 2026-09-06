"use server";

import {
  commercialApplyNegotiation,
  commercialMoveMilestone,
  commercialNegotiate,
  commercialSetPaymentPlan,
  commercialToggleScope,
  ensureCommercialProposal,
  getCommercialVersionBundle,
  listCommercialVersions,
} from "@/lib/commercial/service";
import type {
  NegotiationSuggestion,
  PaymentPlanId,
} from "@/lib/commercial/types";
import { requireProjectAccess } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

async function requireProposalProjectAccess(proposalId: string) {
  const row = await prisma.proposal.findUnique({
    where: { id: proposalId },
    select: { projectId: true },
  });
  if (!row) {
    const { AuthDeniedError, AUTH_DENIED } = await import("@/lib/auth/guards");
    throw new AuthDeniedError(AUTH_DENIED);
  }
  await requireProjectAccess(row.projectId);
}

export async function loadCommercialWorkspace(projectId: string) {
  await requireProjectAccess(projectId);
  return ensureCommercialProposal(projectId);
}

export async function toggleCommercialScope(input: {
  proposalId: string;
  itemId: string;
  included: boolean;
}) {
  await requireProposalProjectAccess(input.proposalId);
  return commercialToggleScope(input);
}

export async function setCommercialPaymentPlan(input: {
  proposalId: string;
  plan: PaymentPlanId;
}) {
  await requireProposalProjectAccess(input.proposalId);
  return commercialSetPaymentPlan(input);
}

export async function moveCommercialMilestone(input: {
  proposalId: string;
  milestoneId: string;
  week: number;
}) {
  await requireProposalProjectAccess(input.proposalId);
  return commercialMoveMilestone(input);
}

export async function askCommercialNegotiation(input: {
  proposalId: string;
  message: string;
}) {
  await requireProposalProjectAccess(input.proposalId);
  return commercialNegotiate(input);
}

export async function applyCommercialNegotiation(input: {
  proposalId: string;
  action: NegotiationSuggestion["action"];
}) {
  await requireProposalProjectAccess(input.proposalId);
  return commercialApplyNegotiation(input);
}

export async function getCommercialVersionHistory(proposalId: string) {
  await requireProposalProjectAccess(proposalId);
  return listCommercialVersions(proposalId);
}

export async function loadCommercialVersion(
  proposalId: string,
  versionNumber: number,
) {
  await requireProposalProjectAccess(proposalId);
  return getCommercialVersionBundle(proposalId, versionNumber);
}
