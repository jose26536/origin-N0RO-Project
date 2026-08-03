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

export async function loadCommercialWorkspace(projectId: string) {
  return ensureCommercialProposal(projectId);
}

export async function toggleCommercialScope(input: {
  proposalId: string;
  itemId: string;
  included: boolean;
}) {
  return commercialToggleScope(input);
}

export async function setCommercialPaymentPlan(input: {
  proposalId: string;
  plan: PaymentPlanId;
}) {
  return commercialSetPaymentPlan(input);
}

export async function moveCommercialMilestone(input: {
  proposalId: string;
  milestoneId: string;
  week: number;
}) {
  return commercialMoveMilestone(input);
}

export async function askCommercialNegotiation(input: {
  proposalId: string;
  message: string;
}) {
  return commercialNegotiate(input);
}

export async function applyCommercialNegotiation(input: {
  proposalId: string;
  action: NegotiationSuggestion["action"];
}) {
  return commercialApplyNegotiation(input);
}

export async function getCommercialVersionHistory(proposalId: string) {
  return listCommercialVersions(proposalId);
}

export async function loadCommercialVersion(
  proposalId: string,
  versionNumber: number,
) {
  return getCommercialVersionBundle(proposalId, versionNumber);
}
