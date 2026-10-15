"use client";

import Link from "next/link";
import { productOperatingBrief, type BriefMode } from "@/lib/noro-data/ai/product-workflows";
import type { NoroProductId } from "@/lib/noro-data/types";
import { useNoroSessionOptional } from "./session";

const MODE_LABEL: Record<BriefMode, string> = {
  activation: "Product readiness",
  orchestration: "Orchestration",
  evidence: "Evidence intelligence",
};

const TONE: Record<"ok" | "warn" | "muted", string> = {
  ok: "text-emerald-200/90",
  warn: "text-amber-200/90",
  muted: "text-[var(--text-muted)]",
};

export function OperatingBrief({ product }: { product: NoroProductId | "verify" | "commerce" | "missions" }) {
  const session = useNoroSessionOptional();
  const brief = productOperatingBrief(product, session?.snap ?? null);
  const doneBits = [brief.readiness.signedIn, brief.readiness.planActive, brief.readiness.evidenceReady].filter(Boolean).length;

  return (
    <section className="noro-operating-brief mb-7" aria-label={`${brief.title} operating brief`}>
      <header className="noro-operating-brief__header">
        <div>
          <p className="noro-operating-brief__kicker">{MODE_LABEL[brief.mode]}</p>
          <h2 className="noro-operating-brief__title">{brief.title}</h2>
          <p className="noro-operating-brief__promise">{brief.promise}</p>
        </div>
        <div className="noro-operating-brief__progress" aria-label={`Readiness ${doneBits} of 3`}>
          <span className="font-mono text-[13px] tabular-nums text-[var(--text-primary)]">{doneBits}/3</span>
          <span className="text-[11px] text-[var(--text-muted)]">{brief.readiness.complete ? "Ready" : "Readiness"}</span>
        </div>
      </header>

      <p className="noro-operating-brief__situation">
        <span className="noro-operating-brief__label">Now</span>
        {brief.situation}
      </p>

      <div className="noro-operating-brief__grid">
        <div>
          <p className="noro-operating-brief__label">What N0RO knows</p>
          <ul className="noro-operating-brief__facts">
            {brief.known.map((f) => (
              <li key={f.label}>
                <span>{f.label}</span>
                <strong className={TONE[f.tone]}>{f.value}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="noro-operating-brief__label">Needs attention</p>
          {brief.attention.length ? (
            <ul className="noro-operating-brief__attention">
              {brief.attention.slice(0, 3).map((a) => (
                <li key={a.id}>
                  <strong>{a.title}</strong>
                  <span>{a.detail}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[var(--text-muted)]">Nothing blocking. Continue with the next action.</p>
          )}
        </div>

        <div>
          <p className="noro-operating-brief__label">Authority</p>
          <dl className="noro-operating-brief__authority">
            <div>
              <dt>Can run</dt>
              <dd>{brief.authority.canRun.join(" · ") || "—"}</dd>
            </div>
            <div>
              <dt>Needs your approval</dt>
              <dd>{brief.authority.needsApproval.join(" · ") || "—"}</dd>
            </div>
            {brief.authority.alreadyDone.length ? (
              <div>
                <dt>Already done</dt>
                <dd>{brief.authority.alreadyDone.join(" · ")}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>

      <footer className="noro-operating-brief__footer">
        <div>
          <p className="noro-operating-brief__label">Best next action</p>
          <p className="text-[13px] text-[var(--text-secondary)]">{brief.next.why}</p>
        </div>
        <Link href={brief.next.href} className="noro-operating-brief__cta">
          {brief.next.label}
        </Link>
      </footer>
    </section>
  );
}

/** @deprecated Prefer OperatingBrief — alias kept for existing imports. */
export { OperatingBrief as AiNativeWorkflow };
