"use client";

import { useState } from "react";
import Link from "next/link";
import { CREDIT_PACKS } from "@/lib/noro-data/policy";
import { INTELLIGENCE_PLANS, LEADS_VALUE_PRICES_USD } from "@/lib/noro-data/products";

export default function PricingSection() {
  const [interval, setInterval] = useState<"month" | "year">("month");
  return (
    <section className="py-16 sm:py-20" id="pricing">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">Pricing</p>
        <h2 className="mt-3 text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          Pay for the product you use.
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#9b98a8]">
          These are the current configured TEST list prices. Checkout, where enabled, is Stripe TEST
          mode and monthly only. Annual is presentation-only until a yearly Stripe price exists — the
          Annual toggle does not start checkout.
        </p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => setInterval("month")}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold ${interval === "month" ? "bg-white text-black" : "border border-white/15 text-white"}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval("year")}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold ${interval === "year" ? "bg-white text-black" : "border border-white/15 text-white"}`}
          >
            Annual
          </button>
        </div>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          <article className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">NORO API</p>
            <p className="mt-3 text-[18px] font-semibold text-white">Prepaid credits</p>
            <ul className="mt-4 space-y-2 text-[14px] text-[#c4c2d0]">
              {CREDIT_PACKS.map((p) => (
                <li key={p.id} className="flex justify-between">
                  <span>{p.credits.toLocaleString()} credits</span>
                  <span>${p.priceUsd}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12px] text-[#6b7280]">Included: API requests against live endpoints. Usage limit = remaining credits. Overage: buy another TEST pack.</p>
          </article>
          <article className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">NORO Leads</p>
            <p className="mt-3 text-[18px] font-semibold text-white">Find, then converse</p>
            <ul className="mt-4 space-y-2 text-[14px] text-[#c4c2d0]">
              <li>Lead searches from ${LEADS_VALUE_PRICES_USD.company_discovery}</li>
              <li>Enrichments from ${LEADS_VALUE_PRICES_USD.company_profile}</li>
              <li>Verified contacts from ${LEADS_VALUE_PRICES_USD.contact_enrichment}</li>
              <li>Email sends: not billed until a sender is connected</li>
            </ul>
            <p className="mt-4 text-[12px] text-[#6b7280]">Connected senders and mailbox are not live in this revision.</p>
          </article>
          <article className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">NORO Intelligence</p>
            <p className="mt-3 text-[18px] font-semibold text-white">Research subscription</p>
            <ul className="mt-4 space-y-2 text-[14px] text-[#c4c2d0]">
              {INTELLIGENCE_PLANS.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span>
                    {p.name} · {p.watchlists} watchlists
                  </span>
                  <span>
                    {p.monthlyUsd == null
                      ? "Custom"
                      : `$${interval === "year" ? p.monthlyUsd * 12 : p.monthlyUsd}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12px] text-[#6b7280]">Seats: single-account today. AI usage draws the same prepaid credits. TEST checkout is monthly only.</p>
          </article>
        </div>
        <Link href="/data/billing" className="mt-8 inline-flex text-[14px] font-semibold text-[#c4b5fd]">
          Open billing →
        </Link>
      </div>
    </section>
  );
}
