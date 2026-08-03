"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  approveProposal,
  listPendingProposals,
  rejectProposal,
  sendProposal,
  updateProposalContent,
  getProposal,
} from "@/lib/actions/proposal";
import type {
  ProposalListItem,
  ProposalSectionContent,
  ProposalSnapshot,
} from "@/lib/proposal/types";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function InternalProposalsApp({
  initialItems,
  initialProposal,
}: {
  initialItems: ProposalListItem[];
  initialProposal: ProposalSnapshot | null;
}) {
  const [items, setItems] = useState(initialItems);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialProposal?.id ?? initialItems[0]?.id ?? null,
  );
  const [proposal, setProposal] = useState<ProposalSnapshot | null>(
    initialProposal,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selectProposal = (id: string) => {
    setSelectedId(id);
    startTransition(async () => {
      try {
        const data = await getProposal(id);
        setProposal(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load");
      }
    });
  };

  function run(action: () => Promise<ProposalSnapshot>, okMessage?: string) {
    startTransition(async () => {
      try {
        const data = await action();
        setProposal(data);
        setItems(await listPendingProposals());
        if (okMessage) setError(okMessage);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
    });
  }

  return (
    <div className="min-h-dvh bg-[#070707] text-stone-100">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-2xl bg-stone-950/70 p-4 ring-1 ring-white/[0.06]">
          <div className="mb-4 flex items-center justify-between">
            <p className="font-display text-[18px]">N0RO Review</p>
            <Link href="/" className="text-[12px] text-stone-500">
              Home
            </Link>
          </div>
          <p className="mb-4 text-[12px] uppercase tracking-[0.14em] text-stone-500">
            Pending proposals
          </p>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => selectProposal(item.id)}
                  className={`w-full rounded-xl px-3 py-3 text-left text-[13px] transition ${
                    selectedId === item.id
                      ? "bg-stone-100 text-stone-950"
                      : "bg-stone-900/70 text-stone-300 ring-1 ring-white/[0.04]"
                  }`}
                >
                  <span className="block font-medium">{item.startupName}</span>
                  <span className="mt-1 block opacity-70">
                    V{item.currentVersion} · {item.status}
                    {item.total != null && item.currency
                      ? ` · ${money(item.total, item.currency)}`
                      : ""}
                  </span>
                </button>
              </li>
            ))}
            {items.length === 0 ? (
              <li className="text-[13px] text-stone-500">No proposals yet.</li>
            ) : null}
          </ul>
        </aside>

        <main className="rounded-2xl bg-stone-950/50 p-5 ring-1 ring-white/[0.06] sm:p-8">
          {!proposal ? (
            <p className="text-stone-500">
              {pending ? "Loading…" : "Select a proposal to review."}
            </p>
          ) : (
            <ProposalEditor
              key={proposal.versionId}
              proposal={proposal}
              pending={pending}
              onRun={run}
            />
          )}

          {error ? (
            <p className="mt-6 text-[13px] text-stone-400">{error}</p>
          ) : null}
        </main>
      </div>
    </div>
  );
}

function ProposalEditor({
  proposal,
  pending,
  onRun,
}: {
  proposal: ProposalSnapshot;
  pending: boolean;
  onRun: (
    action: () => Promise<ProposalSnapshot>,
    okMessage?: string,
  ) => void;
}) {
  const [subtotal, setSubtotal] = useState(
    String(Math.round(proposal.pricing.subtotal)),
  );
  const [edits, setEdits] = useState(() => {
    const next: Record<string, string> = {};
    for (const section of proposal.sections) {
      next[section.key] = serializeContent(section.content);
    }
    return next;
  });

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[2rem] tracking-[-0.03em]">
            {proposal.startupName}
          </h1>
          <p className="mt-2 text-[13px] text-stone-500">
            {proposal.title} · V{proposal.currentVersion} · {proposal.status}
          </p>
          <p className="mt-1 text-[13px] text-stone-500">
            {proposal.customerEmail ?? "No customer email"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              onRun(() => approveProposal(proposal.id), "Approved.")
            }
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              onRun(() => rejectProposal(proposal.id), "Rejected.")
            }
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              onRun(() => sendProposal(proposal.id), "Sent to customer.")
            }
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
          >
            Send
          </button>
          <Link
            href={`/p/${proposal.publicToken}`}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
          >
            Customer link
          </Link>
        </div>
      </div>

      <div className="mb-8 grid gap-3 rounded-2xl bg-[#0a0a0a] p-4 ring-1 ring-white/[0.05] sm:grid-cols-3">
        <label className="text-[13px]">
          <span className="mb-1 block text-stone-500">Subtotal</span>
          <input
            value={subtotal}
            onChange={(e) => setSubtotal(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-transparent px-3 py-2 text-stone-100 outline-none"
          />
        </label>
        <div className="text-[13px]">
          <span className="mb-1 block text-stone-500">Tax</span>
          <p className="rounded-xl border border-white/10 px-3 py-2 text-stone-300">
            {money(proposal.pricing.taxAmount, proposal.pricing.currency)}
          </p>
        </div>
        <div className="text-[13px]">
          <span className="mb-1 block text-stone-500">Total</span>
          <p className="rounded-xl border border-white/10 px-3 py-2 text-stone-100">
            {money(proposal.pricing.total, proposal.pricing.currency)}
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {proposal.sections.map((section) => (
          <div key={section.key}>
            <p className="mb-2 text-[12px] uppercase tracking-[0.14em] text-stone-500">
              {section.title}
            </p>
            <textarea
              value={edits[section.key] ?? ""}
              onChange={(e) =>
                setEdits((prev) => ({
                  ...prev,
                  [section.key]: e.target.value,
                }))
              }
              rows={8}
              className="w-full rounded-2xl border border-white/10 bg-[#0a0a0a] px-4 py-3 font-mono text-[12px] leading-relaxed text-stone-300 outline-none"
            />
          </div>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            onRun(async () => {
              const sections = proposal.sections.map((section) => ({
                key: section.key,
                title: section.title,
                content: parseContent(
                  edits[section.key] ?? serializeContent(section.content),
                  section.content,
                ),
              }));
              return updateProposalContent({
                proposalId: proposal.id,
                sections,
                subtotal: Number(subtotal),
                changeNote: "Internal review edits",
              });
            }, "Saved as new version.")
          }
          className="rounded-full bg-stone-100 px-5 py-2.5 text-[14px] font-medium text-stone-950 disabled:opacity-50"
        >
          Save new version
        </button>
      </div>
    </>
  );
}

function serializeContent(content: ProposalSectionContent): string {
  return JSON.stringify(content, null, 2);
}

function parseContent(
  raw: string,
  fallback: ProposalSectionContent,
): ProposalSectionContent {
  try {
    return JSON.parse(raw) as ProposalSectionContent;
  } catch {
    return fallback;
  }
}
