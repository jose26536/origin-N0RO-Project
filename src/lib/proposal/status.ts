import { prisma } from "@/lib/db";
import type { ProposalStatus } from "./types";
import { STATUS_TRANSITIONS } from "./types";

export async function transitionProposalStatus(params: {
  proposalId: string;
  toStatus: ProposalStatus;
  note?: string;
  actor?: string;
  extra?: {
    sentAt?: Date | null;
    acceptedAt?: Date | null;
    rejectedAt?: Date | null;
    expiresAt?: Date | null;
  };
}) {
  const proposal = await prisma.proposal.findUnique({
    where: { id: params.proposalId },
  });
  if (!proposal) {
    throw new Error("Proposal not found.");
  }

  const fromStatus = proposal.status as ProposalStatus;
  const allowed = STATUS_TRANSITIONS[fromStatus] ?? [];
  if (fromStatus !== params.toStatus && !allowed.includes(params.toStatus)) {
    throw new Error(
      `Cannot transition proposal from ${fromStatus} to ${params.toStatus}.`,
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.proposal.update({
      where: { id: params.proposalId },
      data: {
        status: params.toStatus,
        ...(params.extra ?? {}),
      },
    });

    await tx.proposalStatusHistory.create({
      data: {
        proposalId: params.proposalId,
        fromStatus,
        toStatus: params.toStatus,
        note: params.note,
        actor: params.actor ?? "system",
      },
    });

    return next;
  });

  return updated;
}
