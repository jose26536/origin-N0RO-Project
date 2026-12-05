"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { productOperatingBrief, type BriefMode } from "@/lib/noro-data/ai/product-workflows";
import type { NoroProductId } from "@/lib/noro-data/types";
import { useNoroSessionOptional } from "./session";

const subscribeNoop = () => () => {};

const MODE_LABEL: Record<BriefMode, string> = {
  activation: "Product readiness",
  orchestration: "Orchestration",
  evidence: "Evidence readiness",
};

const TONE: Record<"ok" | "warn" | "muted", string> = {
  ok: "text-[#4ee59a]",
  warn: "text-[#f5c96a]",
  muted: "text-[var(--fg-3)]",
};

/** Slim readiness strip: what is set up, what is missing, and the one next action. */
export function OperatingBrief({ product }: { product: NoroProductId | "verify" | "commerce" | "missions" }) {
  const session = useNoroSessionOptional();
  // Server HTML never knows the session; render the signed-out brief until hydrated to avoid a mismatch.
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const brief = productOperatingBrief(product, hydrated ? session?.snap ?? null : null);
  const [open, setOpen] = useState(false);
  const steps = [
    { label: "Signed in", done: brief.readiness.signedIn },
    { label: "Plan active", done: brief.readiness.planActive },
    { label: "Evidence ready", done: brief.readiness.evidenceReady },
  ];
  const doneBits = steps.filter((s) => s.done).length;

  if (brief.readiness.complete && !open) {
    return (
      <section className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] px-4 py-2.5" aria-label={`${brief.title} operating brief`}>
        <p className="flex items-center gap-2 text-[12.5px] text-[var(--fg-2)]">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#00C853]/20 text-[#4ee59a]"><Check className="h-3 w-3" /></span>
          {brief.title} is ready · {brief.situation}
        </p>
        <button type="button" className="text-[12px] text-[var(--fg-3)] hover:text-[var(--fg-1)]" onClick={() => setOpen(true)}>Details</button>
      </section>
    );
  }

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)]" aria-label={`${brief.title} operating brief`}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="n-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-3)]">{MODE_LABEL[brief.mode]}</span>
          <span className="n-mono text-[12px] tabular-nums text-[var(--fg-1)]" aria-label={`Readiness ${doneBits} of 3`}>{doneBits}/3</span>
        </div>
        <ol className="flex flex-wrap items-center gap-1.5">
          {steps.map((s, i) => (
            <li key={s.label} className="flex items-center gap-1.5">
              <span className={`inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] ${s.done ? "border-[#00C853]/30 bg-[#00C853]/10 text-[#4ee59a]" : "border-[var(--line-2)] text-[var(--fg-3)]"}`}>
                {s.done ? <Check className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />}
                {s.label}
              </span>
              {i < steps.length - 1 ? <span className="h-px w-3 bg-[var(--line-2)]" /> : null}
            </li>
          ))}
        </ol>
        <p className="min-w-[200px] flex-1 text-[13px] text-[var(--fg-2)]">{brief.situation}</p>
        <div className="flex items-center gap-2">
          <button type="button" className="n-btn n-btn--ghost n-btn--sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            Details <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          <Link href={brief.next.href} className="n-btn n-btn--light n-btn--sm" title={brief.next.why}>
            {brief.next.label} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {open ? (
        <div className="grid gap-6 border-t border-[var(--line-1)] px-4 py-5 sm:px-5 md:grid-cols-3">
          <div>
            <p className="n-eyebrow">What N0RO knows</p>
            <ul className="mt-3 space-y-2">
              {brief.known.map((f) => (
                <li key={f.label} className="flex justify-between gap-3 text-[12.5px]">
                  <span className="text-[var(--fg-3)]">{f.label}</span>
                  <strong className={`font-medium ${TONE[f.tone]}`}>{f.value}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="n-eyebrow">Needs attention</p>
            {brief.attention.length ? (
              <ul className="mt-3 space-y-2.5">
                {brief.attention.slice(0, 3).map((a) => (
                  <li key={a.id} className="text-[12.5px]">
                    <strong className="block font-medium text-[var(--fg-1)]">{a.title}</strong>
                    <span className="text-[var(--fg-3)]">{a.detail}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[12.5px] text-[var(--fg-3)]">Nothing blocking. Continue with the next action.</p>
            )}
          </div>
          <div>
            <p className="n-eyebrow">Authority</p>
            <dl className="mt-3 space-y-2.5 text-[12.5px]">
              <div>
                <dt className="font-medium text-[var(--fg-1)]">Can run</dt>
                <dd className="text-[var(--fg-3)]">{brief.authority.canRun.join(" · ") || "—"}</dd>
              </div>
              <div>
                <dt className="font-medium text-[var(--fg-1)]">Needs your approval</dt>
                <dd className="text-[var(--fg-3)]">{brief.authority.needsApproval.join(" · ") || "—"}</dd>
              </div>
              {brief.authority.alreadyDone.length ? (
                <div>
                  <dt className="font-medium text-[var(--fg-1)]">Already done</dt>
                  <dd className="text-[var(--fg-3)]">{brief.authority.alreadyDone.join(" · ")}</dd>
                </div>
              ) : null}
            </dl>
          </div>
          <p className="n-small md:col-span-3">Best next action: {brief.next.why}</p>
        </div>
      ) : null}
    </section>
  );
}

/** @deprecated Prefer OperatingBrief — alias kept for existing imports. */
export { OperatingBrief as AiNativeWorkflow };
