"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  acceptProposal,
  approveProposal,
  completeCheckoutForProject,
  getProposal,
  sendProposal,
} from "@/lib/actions/proposal";
import {
  applyCommercialNegotiation,
  askCommercialNegotiation,
  getCommercialVersionHistory,
  loadCommercialVersion,
  loadCommercialWorkspace,
  moveCommercialMilestone,
  setCommercialPaymentPlan,
  toggleCommercialScope,
} from "@/lib/actions/commercial";
import type { CommercialWorkspace } from "@/lib/commercial/types";
import type { ProposalSnapshot } from "@/lib/proposal/types";
import {
  GhostButton,
  PrimaryButton,
  SectionHeader,
  StatusPill,
} from "@/components/product/primitives";
import { DashboardSkeleton } from "@/components/brain/studio/ui";
import { TestModePaymentNotice } from "@/components/payments/TestModePaymentNotice";
import { TEST_MODE_PAYMENT_NOTICE } from "@/lib/payments/provenance";

type Tab =
  | "summary"
  | "scope"
  | "timeline"
  | "pricing"
  | "roi"
  | "risks"
  | "negotiate"
  | "versions";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function CommercialProposalPhase({
  projectId,
  onPaid,
}: {
  projectId: string;
  onPaid: () => void;
}) {
  const [proposal, setProposal] = useState<ProposalSnapshot | null>(null);
  const [workspace, setWorkspace] = useState<CommercialWorkspace | null>(null);
  const [versions, setVersions] = useState<
    Awaited<ReturnType<typeof getCommercialVersionHistory>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invoiceReady, setInvoiceReady] = useState(false);
  const [tab, setTab] = useState<Tab>("summary");
  const [negotiateMsg, setNegotiateMsg] = useState("");
  const [viewingVersion, setViewingVersion] = useState<number | null>(null);

  const applyBundle = useCallback(
    (bundle: { proposal: ProposalSnapshot; workspace: CommercialWorkspace }) => {
      setProposal(bundle.proposal);
      setWorkspace(bundle.workspace);
      setViewingVersion(bundle.proposal.currentVersion);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void loadCommercialWorkspace(projectId)
      .then(async (bundle) => {
        if (cancelled) return;
        applyBundle(bundle);
        const history = await getCommercialVersionHistory(bundle.proposal.id);
        if (!cancelled) {
          setVersions(history);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Commercial analysis failed");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, applyBundle]);

  const run = async (
    fn: () => Promise<{ proposal: ProposalSnapshot; workspace: CommercialWorkspace }>,
  ) => {
    setBusy(true);
    setError(null);
    try {
      const bundle = await fn();
      applyBundle(bundle);
      const history = await getCommercialVersionHistory(bundle.proposal.id);
      setVersions(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const acceptAndCheckout = async () => {
    if (!proposal) return;
    setBusy(true);
    setError(null);
    try {
      let snap = await getProposal(proposal.id);
      if (snap.status === "draft" || snap.status === "internal_review") {
        snap = await approveProposal(snap.id);
      }
      if (snap.status === "approved") {
        try {
          if (snap.customerEmail) snap = await sendProposal(snap.id);
        } catch {
          /* continue */
        }
      }
      setProposal(snap);
      if (snap.status === "sent" || snap.status === "approved") {
        try {
          if (snap.status === "sent" || snap.customerEmail) {
            await acceptProposal(snap.publicToken);
          }
        } catch {
          /* continue */
        }
      }
      setInvoiceReady(true);
    } catch (err) {
      setInvoiceReady(true);
      setError(
        err instanceof Error
          ? `${err.message} — complete checkout to unlock build.`
          : "Checkout ready",
      );
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      await completeCheckoutForProject(projectId);
      onPaid();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Test payment confirmation failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const narrativeSections = useMemo(
    () =>
      (proposal?.sections ?? []).filter(
        (s) => s.key !== "commercial_workspace" && s.key !== "fixed_price",
      ),
    [proposal],
  );

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#05060a] p-6">
        <DashboardSkeleton />
        <p className="mt-6 text-center text-[13px] text-[#9b98a8]">
          AI Commercial Intelligence — analysing complexity, pricing, timeline…
        </p>
      </div>
    );
  }

  if (!proposal || !workspace) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#05060a] px-6 text-[13px] text-[#9b98a8]">
        {error ?? "Commercial workspace unavailable."}
      </div>
    );
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "summary", label: "Summary" },
    { id: "scope", label: "Scope" },
    { id: "timeline", label: "Timeline" },
    { id: "pricing", label: "Pricing" },
    { id: "roi", label: "ROI" },
    { id: "risks", label: "Risks" },
    { id: "negotiate", label: "Negotiate" },
    { id: "versions", label: "Versions" },
  ];

  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 45% 30% at 10% 0%, rgba(52,211,153,0.12), transparent 50%), radial-gradient(ellipse 40% 28% at 90% 5%, rgba(110,168,255,0.1), transparent 45%)",
        }}
      />

      <div className="relative mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="AI Commercial Intelligence"
          title="Interactive proposal"
          description="Transparent scope, live pricing, timeline, ROI, and payment options — edit anything and N0RO recalculates. Execution unlocks only after payment."
          action={
            <div className="flex flex-wrap gap-2">
              <StatusPill label={`v${proposal.currentVersion}`} tone="neutral" />
              <StatusPill label={proposal.status} tone="live" />
              <StatusPill
                label={`${Math.round(workspace.analysis.confidence * 100)}% confidence`}
                tone="ok"
              />
            </div>
          }
        />

        {error ? (
          <p className="mb-4 text-[13px] text-amber-200" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Investment",
              value: money(workspace.total, workspace.currency),
            },
            {
              label: "Deposit to start",
              value: money(workspace.depositAmount, workspace.currency),
            },
            {
              label: "Delivery window",
              value: `${workspace.timeline.length} weeks`,
            },
            {
              label: "Risk",
              value: workspace.analysis.riskBand,
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4"
            >
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                {card.label}
              </p>
              <p className="mt-2 text-[1.35rem] font-semibold capitalize">
                {card.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3 py-1.5 text-[12px] ${
                tab === t.id
                  ? "bg-white text-black"
                  : "border border-white/10 text-[#9b98a8] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-5 sm:p-6"
            >
              {tab === "summary" ? (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-[1.2rem] font-semibold">{proposal.title}</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#c4c2d0]">
                      {workspace.analysis.summary}
                    </p>
                  </div>
                  <dl className="grid gap-3 sm:grid-cols-2 text-[12px]">
                    <Row
                      label="Complexity"
                      value={`${Math.round(workspace.analysis.businessComplexity * 100)}%`}
                    />
                    <Row label="Features" value={String(workspace.analysis.featureCount)} />
                    <Row label="Modules" value={String(workspace.analysis.moduleCount)} />
                    <Row label="Screens" value={String(workspace.analysis.screenCount)} />
                    <Row label="Team" value={`${workspace.analysis.teamSize} people`} />
                    <Row
                      label="Eng / QA / Deploy"
                      value={`${workspace.analysis.engineeringWeeks} / ${workspace.analysis.qaWeeks} / ${workspace.analysis.deploymentWeeks} wks`}
                    />
                  </dl>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                      User types
                    </p>
                    <p className="mt-1 text-[13px] text-[#c4c2d0]">
                      {workspace.analysis.userTypes.join(" · ")}
                    </p>
                  </div>
                  <div className="space-y-3">
                    {narrativeSections.slice(0, 4).map((s) => (
                      <div key={s.key} className="rounded-xl bg-white/[0.03] p-3">
                        <p className="text-[12px] font-medium text-emerald-300/90">
                          {s.title}
                        </p>
                        <p className="mt-1 text-[12px] text-[#9b98a8]">
                          {[
                            s.content.headline,
                            ...(s.content.paragraphs ?? []),
                          ]
                            .filter(Boolean)
                            .join(" ")
                            .slice(0, 220)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {tab === "scope" ? (
                <div className="space-y-3">
                  <p className="text-[13px] text-[#9b98a8]">
                    Toggle inclusions — AI recalculates price, milestones, and ROI
                    instantly. Must-have lines stay locked.
                  </p>
                  {workspace.lineItems
                    .filter((i) => i.category === "module")
                    .map((item) => (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${
                          item.included
                            ? "border-white/[0.1] bg-white/[0.03]"
                            : "border-dashed border-white/[0.06] opacity-60"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={item.included}
                          disabled={busy || !item.removable}
                          onChange={(e) =>
                            void run(() =>
                              toggleCommercialScope({
                                proposalId: proposal.id,
                                itemId: item.id,
                                included: e.target.checked,
                              }),
                            )
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-medium">{item.label}</span>
                            <span className="text-[13px]">
                              {money(item.amount, workspace.currency)}
                            </span>
                          </span>
                          <span className="mt-1 block text-[12px] text-[#9b98a8]">
                            {item.explanation}
                          </span>
                          <span className="mt-1 text-[10px] uppercase tracking-wide text-[#6b7280]">
                            {item.priority} · {Math.round(item.hours)}h
                          </span>
                        </span>
                      </label>
                    ))}
                </div>
              ) : null}

              {tab === "timeline" ? (
                <div className="space-y-4">
                  <div className="flex gap-1 overflow-x-auto pb-2">
                    {workspace.timeline.map((w) => (
                      <div
                        key={w.week}
                        className={`min-w-[88px] rounded-xl border p-2 text-center text-[11px] ${
                          w.onCriticalPath
                            ? "border-emerald-500/40 bg-emerald-500/10"
                            : "border-white/[0.08]"
                        }`}
                      >
                        <p className="font-medium">W{w.week}</p>
                        <p className="mt-1 text-[#9b98a8] line-clamp-2">{w.focus}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-3">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                      Milestones
                    </p>
                    {workspace.milestones.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium">{m.name}</p>
                          <p className="text-[12px] text-[#9b98a8]">
                            {m.percent}% · {money(m.amount, workspace.currency)} ·{" "}
                            {m.deliverables.join(", ")}
                          </p>
                        </div>
                        <label className="text-[11px] text-[#9b98a8]">
                          Week
                          <input
                            type="number"
                            min={1}
                            max={workspace.timeline.length}
                            value={m.week}
                            disabled={busy || m.locked}
                            onChange={(e) =>
                              void run(() =>
                                moveCommercialMilestone({
                                  proposalId: proposal.id,
                                  milestoneId: m.id,
                                  week: Number(e.target.value),
                                }),
                              )
                            }
                            className="ml-2 w-16 rounded-lg border border-white/10 bg-transparent px-2 py-1 text-white"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {tab === "pricing" ? (
                <div className="space-y-4">
                  <ul className="space-y-2">
                    {workspace.lineItems
                      .filter((i) => i.included)
                      .map((item) => (
                        <li
                          key={item.id}
                          className="flex justify-between gap-3 border-b border-white/[0.05] py-2 text-[12px]"
                        >
                          <span>
                            <span className="text-white">{item.label}</span>
                            <span className="mt-0.5 block text-[#6b7280]">
                              {item.explanation.slice(0, 100)}
                            </span>
                          </span>
                          <span className="shrink-0 font-medium">
                            {money(item.amount, workspace.currency)}
                          </span>
                        </li>
                      ))}
                  </ul>
                  <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
                    <Row
                      label="Subtotal"
                      value={money(workspace.subtotal, workspace.currency)}
                    />
                    <Row
                      label={`Tax (${Math.round(workspace.taxRate * 100)}%)`}
                      value={money(workspace.taxAmount, workspace.currency)}
                    />
                    <Row
                      label="Total"
                      value={money(workspace.total, workspace.currency)}
                    />
                    <Row
                      label="Deposit"
                      value={money(workspace.depositAmount, workspace.currency)}
                    />
                  </dl>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                      Payment options
                    </p>
                    <div className="mt-2 space-y-2">
                      {workspace.paymentOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              setCommercialPaymentPlan({
                                proposalId: proposal.id,
                                plan: opt.id,
                              }),
                            )
                          }
                          className={`w-full rounded-xl border p-3 text-left ${
                            workspace.selectedPaymentPlan === opt.id
                              ? "border-emerald-400/50 bg-emerald-500/10"
                              : "border-white/[0.08] hover:bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-medium">{opt.label}</span>
                            {opt.recommended ? (
                              <StatusPill label="AI recommends" tone="ok" />
                            ) : null}
                          </div>
                          <p className="mt-1 text-[12px] text-[#9b98a8]">
                            {opt.description} — {opt.why}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              {tab === "roi" ? (
                <div className="space-y-4 text-[13px]">
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <Row
                      label="Development cost"
                      value={money(workspace.roi.developmentCost, workspace.currency)}
                    />
                    <Row
                      label="Est. revenue Y1"
                      value={money(
                        workspace.roi.estimatedRevenueYear1,
                        workspace.currency,
                      )}
                    />
                    <Row
                      label="Break-even"
                      value={`${workspace.roi.breakEvenMonths} months`}
                    />
                    <Row
                      label="Estimated ROI"
                      value={`${workspace.roi.estimatedRoiPercent}%`}
                    />
                    <Row
                      label="Payback"
                      value={`${workspace.roi.paybackMonths} months`}
                    />
                  </dl>
                  <p className="text-[#c4c2d0]">{workspace.roi.growthPotential}</p>
                  <ul className="space-y-1 text-[#9b98a8]">
                    {workspace.roi.businessImpact.map((b) => (
                      <li key={b}>· {b}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {tab === "risks" ? (
                <div className="space-y-4">
                  <ul className="space-y-2">
                    {workspace.risks.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-xl border border-white/[0.08] p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill
                            label={r.band}
                            tone={
                              r.band === "high"
                                ? "warn"
                                : r.band === "medium"
                                  ? "live"
                                  : "ok"
                            }
                          />
                          <span className="text-[13px] font-medium">{r.title}</span>
                          <span className="text-[10px] text-[#6b7280]">
                            {r.owner}
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] text-[#9b98a8]">{r.detail}</p>
                      </li>
                    ))}
                  </ul>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                      Assumptions
                    </p>
                    <ul className="mt-2 space-y-1 text-[12px] text-[#c4c2d0]">
                      {workspace.assumptions.map((a) => (
                        <li key={a}>· {a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                      Customer responsibilities
                    </p>
                    <ul className="mt-2 space-y-1 text-[12px] text-[#c4c2d0]">
                      {workspace.customerResponsibilities.map((a) => (
                        <li key={a}>· {a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {tab === "negotiate" ? (
                <div className="space-y-4">
                  <p className="text-[13px] text-[#9b98a8]">
                    Tell N0RO what feels off — price, timeline, cash flow. AI proposes
                    options without silently cutting quality.
                  </p>
                  <textarea
                    value={negotiateMsg}
                    onChange={(e) => setNegotiateMsg(e.target.value)}
                    rows={3}
                    placeholder='e.g. "This is too expensive" or "We need monthly payments"'
                    className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[13px] outline-none"
                  />
                  <PrimaryButton
                    disabled={busy || !negotiateMsg.trim()}
                    onClick={() => {
                      const msg = negotiateMsg.trim();
                      setNegotiateMsg("");
                      void run(() =>
                        askCommercialNegotiation({
                          proposalId: proposal.id,
                          message: msg,
                        }),
                      );
                    }}
                  >
                    Ask AI negotiator
                  </PrimaryButton>
                  {workspace.negotiationLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-white/[0.08] p-3"
                    >
                      <p className="text-[12px] text-white">“{entry.message}”</p>
                      <ul className="mt-2 space-y-2">
                        {entry.suggestions.map((s) => (
                          <li
                            key={s.id}
                            className="rounded-lg bg-white/[0.03] p-2 text-[12px]"
                          >
                            <p className="font-medium">{s.title}</p>
                            <p className="text-[#9b98a8]">{s.detail}</p>
                            <p className="mt-1 text-[11px] text-emerald-300/80">
                              {s.impact}
                            </p>
                            <GhostButton
                              className="mt-2"
                              disabled={busy}
                              onClick={() =>
                                void run(() =>
                                  applyCommercialNegotiation({
                                    proposalId: proposal.id,
                                    action: s.action,
                                  }),
                                )
                              }
                            >
                              Apply
                            </GhostButton>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : null}

              {tab === "versions" ? (
                <ul className="space-y-2">
                  {versions.map((v) => (
                    <li key={v.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const bundle = await loadCommercialVersion(
                              proposal.id,
                              v.versionNumber,
                            );
                            setViewingVersion(v.versionNumber);
                            return bundle;
                          })
                        }
                        className={`w-full rounded-xl border p-3 text-left ${
                          viewingVersion === v.versionNumber
                            ? "border-emerald-400/40 bg-emerald-500/10"
                            : "border-white/[0.08]"
                        }`}
                      >
                        <p className="text-[13px] font-medium">
                          Proposal V{v.versionNumber}
                          {v.total != null && v.currency
                            ? ` · ${money(v.total, v.currency)}`
                            : ""}
                        </p>
                        <p className="mt-1 text-[12px] text-[#9b98a8]">
                          {v.changeNote ?? "Revision"}
                        </p>
                        <p className="text-[10px] text-[#6b7280]">
                          {new Date(v.createdAt).toLocaleString()}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </motion.div>
          </AnimatePresence>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5">
              <TestModePaymentNotice className="text-[12px] font-medium tracking-wide text-amber-200" />
              <p className="mt-3 text-[11px] uppercase tracking-[0.16em] text-emerald-300/90">
                Ready when you are
              </p>
              <p className="mt-2 text-[1.5rem] font-semibold">
                {money(workspace.depositAmount, workspace.currency)}
              </p>
              <p className="mt-1 text-[12px] text-[#c4c2d0]">
                Deposit under {workspace.selectedPaymentPlan.replace(/_/g, " ")} ·
                remaining {money(workspace.total - workspace.depositAmount, workspace.currency)}
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {!invoiceReady ? (
                  <PrimaryButton
                    disabled={busy}
                    onClick={() => void acceptAndCheckout()}
                  >
                    Approve proposal & prepare checkout
                  </PrimaryButton>
                ) : (
                  <PrimaryButton disabled={busy} onClick={() => void pay()}>
                    {busy ? "Processing…" : "Confirm test payment"}
                  </PrimaryButton>
                )}
                <Link href={`/p/${proposal.publicToken}`}>
                  <GhostButton className="w-full">Open shareable proposal</GhostButton>
                </Link>
              </div>
              <p className="mt-3 text-[11px] text-[#6b7280]">
                {TEST_MODE_PAYMENT_NOTICE} This control records a local test
                mark-paid flag and opens the build dashboard. No card is charged.
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                After test payment confirmation
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12px] text-[#c4c2d0]">
                <li>Local test mark-paid is stored (not a verified charge)</li>
                <li>Build dashboard opens in test mode</li>
                <li>Operational workers remain gated until independently enabled</li>
              </ol>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4 text-[12px]">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                Change log
              </p>
              <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-[#9b98a8]">
                {workspace.changeLog.slice(0, 8).map((c) => (
                  <li key={c.id}>
                    <span className="text-white">{c.note}</span>
                    <span className="mt-0.5 block text-[10px]">
                      {money(c.totalBefore, workspace.currency)} →{" "}
                      {money(c.totalAfter, workspace.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
      <dt className="text-[#6b7280]">{label}</dt>
      <dd className="text-right font-medium text-white">{value}</dd>
    </div>
  );
}
