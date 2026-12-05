"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";
import { useNoroSessionOptional } from "./session";
import { brandCopy } from "@/components/n0ro/brand";

const ACTIVE = new Set(["active", "trialing", "trial", "past_due"]);

/** Compact trial terms bar. Hidden once the account already has this product. */
export function LaunchOffer({ product, className = "" }: { product: keyof typeof LAUNCH_OFFERS; className?: string }) {
  const session = useNoroSessionOptional();
  const sub = session?.snap?.subscriptions?.[product];
  if (sub && ACTIVE.has(String(sub.status).toLowerCase())) return null;
  const p = LAUNCH_OFFERS[product];
  return (
    <section className={`mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-[rgba(124,92,255,0.28)] bg-[linear-gradient(90deg,rgba(124,92,255,0.12),rgba(46,127,255,0.04)_60%,transparent)] px-4 py-3.5 sm:px-5 ${className}`} aria-label={`${p.name} trial`}>
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[#7C5CFF]/20 text-[#b9a9ff]">
        <Sparkles className="h-4 w-4" />
      </span>
      <div className="min-w-[220px] flex-1">
        <p className="text-[13.5px] font-medium text-[var(--fg-1)]">
          2-day free trial · {p.free} {p.unit} included · $0 today
        </p>
        <p className="mt-0.5 text-[12px] text-[var(--fg-3)]">
          Card required. Then ${p.monthlyUsd} every month for {p.limit.toLocaleString("en-US")} {p.unit} per billing month. Cancel before trial end to avoid the first charge.
        </p>
      </div>
      <Link href={`/data/billing?product=${product}#${product}`} className="n-btn n-btn--primary n-btn--sm">
        Start free trial
      </Link>
    </section>
  );
}

export function LaunchPricing() {
  return (
    <section id="pricing" className="py-10">
      <h2 className="n-h2">Choose your 2-day free trial.</h2>
      <p className="n-body mt-3 max-w-2xl">Card required. $0 today, then automatic monthly billing at the price shown. Cancel in Manage billing before the trial ends to avoid the first charge.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(LAUNCH_OFFERS).map(([id, p]) => (
          <article key={id} className="n-card p-6">
            <h3 className="font-semibold">{brandCopy(p.name)}</h3>
            <p className="mt-4 text-3xl font-semibold tracking-[-0.03em]">${p.monthlyUsd}<span className="text-sm font-normal text-[var(--fg-3)]">/month</span></p>
            <p className="mt-3 text-sm text-[var(--fg-2)]">{p.limit.toLocaleString("en-US")} {p.unit}/month</p>
            <p className="mt-2 text-sm text-[var(--fg-3)]">{p.free} {p.unit} during the 2-day trial. $0 today; then ${p.monthlyUsd} every month.</p>
            <Link href={`/data/billing?product=${id}#${id}`} className="n-btn n-btn--light n-btn--sm mt-6">Start free trial</Link>
          </article>
        ))}
      </div>
    </section>
  );
}
