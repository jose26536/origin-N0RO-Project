"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import {
  NORO_SUBSCRIPTIONS,
  NORO_TRIAL,
  trialThenPriceLine,
} from "@/lib/noro-data/commercial-catalog";

export default function PricingSection() {
  return (
    <section className="py-20 sm:py-28" id="pricing">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <p className="noro-caption">Pricing</p>
        <h2 className="noro-type-h1 mt-4">Simple, transparent pricing</h2>
        <p className="noro-type-body-l mt-4 max-w-2xl">
          Live Stripe subscription prices. {NORO_TRIAL.disclosure}.
        </p>

        <div className="mt-12 grid justify-center gap-8 sm:grid-cols-2 xl:grid-cols-4">
          {NORO_SUBSCRIPTIONS.map((product) => (
            <article
              key={product.id}
              className={`noro-card relative flex h-full min-h-[400px] w-full max-w-[300px] flex-col p-7 ${
                product.popular
                  ? "border-[rgba(124,92,255,0.55)] shadow-[0_0_40px_rgba(124,92,255,0.18)] xl:scale-[1.03]"
                  : ""
              }`}
            >
              {product.popular ? (
                <span className="noro-chip noro-chip-confirmed absolute -top-3 right-4">
                  Most popular
                </span>
              ) : null}
              <h3 className="noro-type-h3" style={{ color: product.accent }}>
                {product.name}
              </h3>
              <p className="noro-type-body-s mt-2">{product.tagline}</p>
              <div className="mt-6">
                <p className="noro-type-stat text-[2.5rem]">
                  ${product.monthlyUsd}
                  <span className="ml-1 text-sm font-normal text-[#6E7281]">/month</span>
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#A8AABC]">
                  {trialThenPriceLine(product.monthlyUsd)}
                </p>
              </div>
              <Link href={`/data/billing?product=${product.id}#${product.id}`} className="noro-btn noro-btn-primary mt-7 w-full">
                {NORO_TRIAL.cta}
              </Link>
              <ul className="mt-7 space-y-2.5 text-sm text-[#D4D7E3]">
                {product.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#00C853]" aria-hidden />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-[#6E7281]">
          <span>$0 today</span>
          <span aria-hidden>·</span>
          <span>2-day free trial</span>
          <span aria-hidden>·</span>
          <span>Card required</span>
          <span aria-hidden>·</span>
          <span>Then monthly unless canceled</span>
          <span aria-hidden>·</span>
          <Link href="/data/billing" className="text-[#7C5CFF] hover:text-[#00D9FF]">
            Open billing →
          </Link>
        </div>
      </div>
    </section>
  );
}
