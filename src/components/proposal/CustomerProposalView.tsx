"use client";

import Link from "next/link";
import type { ProposalSectionContent, ProposalSnapshot } from "@/lib/proposal/types";
import { CUSTOMER_VISIBLE_SECTIONS } from "@/lib/proposal/types";
import { TestModePaymentNotice } from "@/components/payments/TestModePaymentNotice";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function SectionBody({ content }: { content: ProposalSectionContent }) {
  return (
    <div className="space-y-5 text-[15px] leading-relaxed text-stone-300">
      {content.headline ? (
        <p className="font-display text-[2rem] tracking-[-0.03em] text-stone-50">
          {content.headline}
        </p>
      ) : null}
      {content.paragraphs?.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {content.bullets ? (
        <ul className="space-y-2">
          {content.bullets.map((item) => (
            <li key={item} className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-stone-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {content.groups?.map((group) => (
        <div key={group.title}>
          <p className="mb-2 text-[12px] uppercase tracking-[0.14em] text-stone-500">
            {group.title}
          </p>
          <ul className="space-y-2">
            {group.items.map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-stone-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {content.table ? (
        <div className="space-y-2">
          {content.table.map((row) => (
            <div
              key={row.label}
              className="flex justify-between gap-4 border-b border-white/[0.04] py-2"
            >
              <span className="text-stone-200">{row.label}</span>
              <span className="text-stone-500">{row.value}</span>
            </div>
          ))}
        </div>
      ) : null}
      {content.metrics ? (
        <div className="space-y-2">
          {content.metrics.map((row) => (
            <div
              key={row.label}
              className="flex justify-between gap-4 border-b border-white/[0.04] py-2"
            >
              <span>{row.label}</span>
              <span className="tabular-nums text-stone-100">{row.value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

type CustomerProposalViewProps = {
  proposal: ProposalSnapshot;
  onAccept: () => void;
  onRequestChanges: () => void;
  accepting?: boolean;
  requesting?: boolean;
  message?: string | null;
};

export function CustomerProposalView({
  proposal,
  onAccept,
  onRequestChanges,
  accepting,
  requesting,
  message,
}: CustomerProposalViewProps) {
  const sections = proposal.sections.filter((section) =>
    CUSTOMER_VISIBLE_SECTIONS.includes(section.key),
  );

  const locked = proposal.status === "accepted";

  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="relative z-10 mx-auto max-w-3xl px-5 pb-28 pt-10 sm:px-8">
        <header className="pb-12">
          <p className="font-display text-[15px] tracking-[-0.02em] text-stone-400">
            N0RO
          </p>
          <h1 className="mt-6 font-display text-[clamp(2.4rem,7vw,3.5rem)] leading-[0.95] tracking-[-0.035em] text-stone-50">
            Software Proposal
          </h1>
          <p className="mt-4 text-[16px] text-stone-400">{proposal.startupName}</p>
          <p className="mt-2 text-[13px] text-stone-500">
            Version {proposal.currentVersion}
            {proposal.status === "accepted" ? " · Accepted" : null}
          </p>
        </header>

        {sections.map((section, index) => (
          <section
            key={section.key}
            className="border-t border-white/[0.06] py-12"
          >
            <p className="mb-3 text-[12px] uppercase tracking-[0.18em] text-stone-500">
              {String(index + 1).padStart(2, "0")}
            </p>
            <h2 className="mb-8 font-display text-[clamp(1.6rem,4vw,2.1rem)] tracking-[-0.03em] text-stone-50">
              {section.title}
            </h2>
            <SectionBody content={section.content} />
            {section.key === "fixed_price" ? (
              <div className="mt-8 rounded-2xl bg-stone-950/60 p-5 ring-1 ring-white/[0.05]">
                <p className="text-[12px] uppercase tracking-[0.14em] text-stone-500">
                  Deposit due to start
                </p>
                <p className="mt-2 font-display text-[2rem] text-stone-50">
                  {money(
                    proposal.pricing.depositAmount,
                    proposal.pricing.currency,
                  )}
                </p>
              </div>
            ) : null}
          </section>
        ))}

        {message ? (
          <p className="mb-6 text-[14px] text-emerald-400/90">{message}</p>
        ) : null}

        {proposal.invoice?.readyForCheckout ? (
          <div className="mb-8 rounded-2xl bg-stone-950/70 p-5 ring-1 ring-white/[0.06]">
            <TestModePaymentNotice className="mb-2 text-[13px] font-medium text-amber-200/90" />
            <p className="text-[14px] text-stone-300">
              Deposit invoice generated. No Stripe session exists on this tree.
            </p>
            <p className="mt-2 tabular-nums text-stone-100">
              {money(proposal.invoice.amount, proposal.invoice.currency)}
            </p>
          </div>
        ) : null}

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#070707]/95 backdrop-blur">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-5 py-4 sm:px-8">
            {!locked ? (
              <>
                <button
                  type="button"
                  onClick={onAccept}
                  disabled={accepting}
                  className="rounded-full bg-stone-100 px-5 py-2.5 text-[14px] font-medium text-stone-950 disabled:opacity-50"
                >
                  {accepting ? "Accepting…" : "Accept Proposal"}
                </button>
                <button
                  type="button"
                  onClick={onRequestChanges}
                  disabled={requesting}
                  className="rounded-full px-5 py-2.5 text-[14px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
                >
                  Request Changes
                </button>
              </>
            ) : (
              <p className="text-[14px] text-stone-400">Proposal accepted</p>
            )}
            <Link
              href={`/p/${proposal.publicToken}/pdf`}
              className="ml-auto rounded-full px-5 py-2.5 text-[14px] text-stone-300 ring-1 ring-white/10"
            >
              Download PDF
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
