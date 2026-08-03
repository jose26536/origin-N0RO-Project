"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { generateProposalForProject } from "@/lib/actions/proposal";
import { getProductPreviewOverview } from "@/lib/product-preview/actions";

/** Internal strip — only after product preview approval. */
export function ProposalHandoff({ projectId }: { projectId: string }) {
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const overview = await getProductPreviewOverview(projectId);
        if (!overview?.approved) {
          if (!cancelled) {
            setBlocked(true);
            setLoading(false);
          }
          return;
        }
        const proposal = await generateProposalForProject(projectId);
        if (cancelled) return;
        setProposalId(proposal.id);
        setStatus(proposal.status);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not generate proposal.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return (
    <motion.div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-[#070707]/95 backdrop-blur"
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.4, duration: 0.45 }}
    >
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-5 py-4 sm:px-8">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] text-stone-200">
            {blocked
              ? "Approve the interactive product preview before proposal."
              : loading
                ? "Generating fixed-price proposal…"
                : error
                  ? error
                  : "Proposal ready for internal review"}
          </p>
          {status ? (
            <p className="mt-1 text-[12px] text-stone-500">
              Status: {status}
              {proposalId ? ` · ${proposalId.slice(0, 8)}` : ""}
            </p>
          ) : null}
        </div>
        <Link
          href="/internal/proposals"
          className="rounded-full bg-stone-100 px-5 py-2.5 text-[13px] font-medium text-stone-950"
        >
          Open review
        </Link>
      </div>
    </motion.div>
  );
}
