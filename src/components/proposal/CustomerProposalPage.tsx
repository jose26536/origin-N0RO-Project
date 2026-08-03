"use client";

import { useState, useTransition } from "react";
import {
  acceptProposal,
  requestProposalChanges,
} from "@/lib/actions/proposal";
import type { ProposalSnapshot } from "@/lib/proposal/types";
import { CustomerProposalView } from "@/components/proposal/CustomerProposalView";

export function CustomerProposalPage({
  initial,
}: {
  initial: ProposalSnapshot;
}) {
  const [proposal, setProposal] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [accepting, startAccept] = useTransition();
  const [requesting, startRequest] = useTransition();

  return (
    <CustomerProposalView
      proposal={proposal}
      accepting={accepting}
      requesting={requesting}
      message={message}
      onAccept={() => {
        startAccept(async () => {
          try {
            const next = await acceptProposal(proposal.publicToken);
            setProposal(next);
            setMessage(
              "Proposal accepted. Deposit invoice is ready for Stripe Checkout.",
            );
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Could not accept.",
            );
          }
        });
      }}
      onRequestChanges={() => {
        const note = window.prompt(
          "What would you like us to change?",
          "Please revise scope and timeline.",
        );
        if (!note) return;
        startRequest(async () => {
          try {
            const next = await requestProposalChanges(
              proposal.publicToken,
              note,
            );
            setProposal(next);
            setMessage("Change request sent. N0RO will revise the proposal.");
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : "Could not request changes.",
            );
          }
        });
      }}
    />
  );
}
