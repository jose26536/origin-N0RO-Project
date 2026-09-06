"use server";

import { prisma } from "@/lib/db";
import {
  requireInternalOperator,
  requireOwnedProject,
  requireProjectAccess,
} from "@/lib/auth/guards";
import { sendProposalReadyEmail } from "@/lib/proposal/mail";
import {
  ensureProposalFromBlueprint,
  getProposalByToken,
  getProposalSnapshot,
  listProposals,
  saveProposalEdits,
} from "@/lib/proposal/service";
import { transitionProposalStatus } from "@/lib/proposal/status";
import type {
  ProposalSectionContent,
} from "@/lib/proposal/types";

function appBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    "http://localhost:3000"
  );
}

export async function generateProposalForProject(projectId: string) {
  await requireOwnedProject(projectId);
  const { assertPreviewApproved } = await import("@/lib/product-preview/actions");
  await assertPreviewApproved(projectId);
  return ensureProposalFromBlueprint(projectId);
}

export async function getProposal(proposalId: string) {
  await requireInternalOperator();
  return getProposalSnapshot(proposalId);
}

export async function getPublicProposal(token: string) {
  await requireInternalOperator();
  const proposal = await getProposalByToken(token);
  if (!["sent", "accepted"].includes(proposal.status)) {
    // Allow internal preview via token only when sent/accepted for customers.
    // Internal tools use authenticated id routes.
    if (proposal.status === "expired") {
      throw new Error("This proposal has expired.");
    }
  }
  return proposal;
}

export async function getPublicProposalForCustomer(token: string) {
  const proposal = await getProposalByToken(token);
  if (!["approved", "sent", "accepted"].includes(proposal.status)) {
    throw new Error("This proposal is not available.");
  }
  return proposal;
}

export async function listPendingProposals() {
  await requireInternalOperator();
  return listProposals();
}

export async function updateProposalContent(input: {
  proposalId: string;
  sections: Array<{
    key: string;
    title: string;
    content: ProposalSectionContent;
  }>;
  subtotal?: number;
  taxRate?: number;
  depositPercent?: number;
  changeNote?: string;
}) {
  await requireInternalOperator();
  return saveProposalEdits({
    proposalId: input.proposalId,
    sections: input.sections,
    pricingOverrides: {
      subtotal: input.subtotal,
      taxRate: input.taxRate,
      depositPercent: input.depositPercent,
    },
    changeNote: input.changeNote ?? "Internal edit — new version",
  });
}

export async function approveProposal(proposalId: string) {
  await requireInternalOperator();
  await transitionProposalStatus({
    proposalId,
    toStatus: "approved",
    note: "Approved in internal review",
    actor: "internal",
  });
  return getProposalSnapshot(proposalId);
}

export async function rejectProposal(proposalId: string, note?: string) {
  await requireInternalOperator();
  await transitionProposalStatus({
    proposalId,
    toStatus: "rejected",
    note: note ?? "Rejected in internal review",
    actor: "internal",
    extra: { rejectedAt: new Date() },
  });
  return getProposalSnapshot(proposalId);
}

export async function sendProposal(proposalId: string) {
  await requireInternalOperator();
  const proposal = await getProposalSnapshot(proposalId);
  if (!proposal.customerEmail) {
    throw new Error("Customer email is required before sending.");
  }

  if (proposal.status === "internal_review") {
    await transitionProposalStatus({
      proposalId,
      toStatus: "approved",
      note: "Auto-approved on send",
      actor: "internal",
    });
  }

  await transitionProposalStatus({
    proposalId,
    toStatus: "sent",
    note: "Sent to customer",
    actor: "internal",
    extra: {
      sentAt: new Date(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    },
  });

  const url = `${appBaseUrl()}/p/${proposal.publicToken}`;
  await sendProposalReadyEmail({
    to: proposal.customerEmail,
    startupName: proposal.startupName,
    proposalTitle: proposal.title,
    proposalUrl: url,
  });

  return getProposalSnapshot(proposalId);
}

export async function acceptProposal(token: string) {
  const current = await getProposalByToken(token);
  if (current.status !== "sent" && current.status !== "approved") {
    throw new Error("Only sent proposals can be accepted.");
  }

  if (current.status === "approved") {
    await transitionProposalStatus({
      proposalId: current.id,
      toStatus: "sent",
      note: "Marked sent on customer acceptance path",
      actor: "customer",
      extra: { sentAt: new Date() },
    });
  }

  await transitionProposalStatus({
    proposalId: current.id,
    toStatus: "accepted",
    note: "Customer accepted proposal",
    actor: "customer",
    extra: { acceptedAt: new Date() },
  });

  const invoice = await prisma.invoice.create({
    data: {
      projectId: current.projectId,
      proposalId: current.id,
      type: "deposit",
      amount: current.pricing.depositAmount,
      currency: current.pricing.currency,
      status: "ready_for_checkout",
      readyForCheckout: true,
    },
  });

  const snapshot = await getProposalSnapshot(current.id);
  return { ...snapshot, invoice };
}

/**
 * TEST / INTERNAL MARK-PAID. Does not call Stripe or any provider.
 * Unlocks Project.status=building after requireOwnedProject.
 */
export async function completeCheckoutForProject(projectId: string) {
  await requireOwnedProject(projectId);
  const { markProjectPaidAfterCheckout } = await import(
    "@/lib/product-preview/actions"
  );
  return markProjectPaidAfterCheckout(projectId);
}

export async function requestProposalChanges(
  token: string,
  message: string,
) {
  const current = await getProposalByToken(token);
  await transitionProposalStatus({
    proposalId: current.id,
    toStatus: "internal_review",
    note: message || "Customer requested changes",
    actor: "customer",
  });
  return getProposalSnapshot(current.id);
}

export async function getProposalStatusHistory(proposalId: string) {
  await requireInternalOperator();
  return prisma.proposalStatusHistory.findMany({
    where: { proposalId },
    orderBy: { createdAt: "asc" },
  });
}
