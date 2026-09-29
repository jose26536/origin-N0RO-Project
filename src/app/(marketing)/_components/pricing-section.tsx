"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { CREDIT_PACKS } from "@/lib/noro-data/policy";
import { INTELLIGENCE_PLANS, LEADS_VALUE_PRICES_USD } from "@/lib/noro-data/products";
import {
  VERIFY_FREE_LIMIT,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify/types";

type Interval = "month" | "year";

const PRODUCTS = [
  {
    id: "verify",
    name: "Verify",
    tagline: "Instant company verification against official sources",
    href: "/verify",
    cta: "Start 14-Day Trial",
    popular: false,
    priceMonth: VERIFY_PAID_MONTHLY_USD,
    priceYear: VERIFY_PAID_MONTHLY_USD * 10,
    freeNote: `${VERIFY_FREE_LIMIT} verifications free`,
    overage: `Then $${VERIFY_PAID_MONTHLY_USD}/mo for ${VERIFY_PAID_CHECKS} checks`,
    features: [
      "Official registry sources",
      "Per-field confidence & status",
      "Email support",
      "Public verify path",
    ],
  },
  {
    id: "api",
    name: "API",
    tagline: "Developer-grade intelligence API",
    href: "/data/api",
    cta: "View Documentation",
    popular: false,
    priceMonth: CREDIT_PACKS[0]?.priceUsd ?? 9,
    priceYear: (CREDIT_PACKS[0]?.priceUsd ?? 9) * 10,
    freeNote: `From $${CREDIT_PACKS[0]?.priceUsd ?? 9} · ${(CREDIT_PACKS[0]?.credits ?? 10_000).toLocaleString()} credits`,
    overage: "Prepaid packs · buy more anytime",
    features: [
      "Live company endpoints",
      "API keys & playground",
      "Usage visibility",
      "Webhook-ready responses",
    ],
  },
  {
    id: "intelligence",
    name: "Intelligence",
    tagline: "AI-powered research and market analysis",
    href: "/data/intelligence",
    cta: "Try Intelligence",
    popular: true,
    priceMonth: INTELLIGENCE_PLANS.find((p) => (p.monthlyUsd ?? 0) > 0)?.monthlyUsd ?? 49,
    priceYear: ((INTELLIGENCE_PLANS.find((p) => (p.monthlyUsd ?? 0) > 0)?.monthlyUsd ?? 49) as number) * 10,
    freeNote: "Trial plan available",
    overage: "Watchlists, signals, grounded answers",
    features: [
      "AI answers with sources",
      "Watchlists & change alerts",
      "Source attribution",
      "Shared credit pool",
    ],
  },
  {
    id: "leads",
    name: "Leads",
    tagline: "Evidence-backed B2B qualification",
    href: "/data/leads",
    cta: "Generate Leads",
    popular: false,
    priceMonth: null as number | null,
    priceYear: null as number | null,
    freeNote: `Discovery from $${LEADS_VALUE_PRICES_USD.company_discovery}`,
    overage: `Full lead from $${LEADS_VALUE_PRICES_USD.full_lead}`,
    features: [
      "Qualified company matches",
      "Evidence-backed reasoning",
      "Lists & pipeline",
      "Bulk export path",
    ],
  },
] as const;

export default function PricingSection() {
  const [interval, setInterval] = useState<Interval>("month");

  return (
    <section className="py-20 sm:py-28" id="pricing">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <p className="noro-caption">Pricing</p>
        <h2 className="noro-type-h1 mt-4">Simple, transparent pricing</h2>
        <p className="noro-type-body-l mt-4 max-w-2xl">
          Choose the plan that fits your intelligence needs. Live TEST list prices from product config.
        </p>

        <div className="mt-10 flex justify-center">
          <div
            className="inline-flex gap-8 border-b border-[rgba(124,92,255,0.15)] pb-1"
            role="group"
            aria-label="Billing interval"
          >
            <button
              type="button"
              onClick={() => setInterval("month")}
              className={`relative pb-3 text-[14px] font-light transition-colors ${
                interval === "month" ? "text-[#F8F9FB]" : "text-[#A8AABC] hover:text-[#D4D7E3]"
              }`}
            >
              Monthly
              {interval === "month" ? (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#7C5CFF]" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setInterval("year")}
              className={`relative pb-3 text-[14px] font-light transition-colors ${
                interval === "year" ? "text-[#F8F9FB]" : "text-[#A8AABC] hover:text-[#D4D7E3]"
              }`}
            >
              Annual
              <span className="ml-2 text-[11px] tracking-[0.04em] text-[#00D9FF]">+2 months free</span>
              {interval === "year" ? (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#7C5CFF]" />
              ) : null}
            </button>
          </div>
        </div>
        {interval === "year" ? (
          <p className="mt-3 text-center text-xs text-[#6E7281]">
            Annual is presentation-only until yearly Stripe prices exist — checkout remains monthly.
          </p>
        ) : null}

        <div className="mt-12 grid justify-center gap-8 sm:grid-cols-2 xl:grid-cols-4">
          {PRODUCTS.map((product) => {
            const price = interval === "year" ? product.priceYear : product.priceMonth;
            return (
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
                <h3 className="noro-type-h3">{product.name}</h3>
                <p className="noro-type-body-s mt-2">{product.tagline}</p>
                <div className="mt-6">
                  {price == null ? (
                    <p className="noro-type-stat text-[2.5rem]">Usage</p>
                  ) : (
                    <p className="noro-type-stat text-[2.5rem]">
                      ${price}
                      <span className="ml-1 text-sm font-normal text-[#6E7281]">
                        /{interval === "year" ? "year" : "month"}
                      </span>
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[#00C853]">{product.freeNote}</p>
                  <p className="mt-1 text-xs text-[#6E7281]">{product.overage}</p>
                </div>
                <Link href={product.href} className="noro-btn noro-btn-primary mt-7 w-full">
                  {product.cta}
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
            );
          })}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-[#6E7281]">
          <span>No credit card required for trial Verify checks</span>
          <span aria-hidden>·</span>
          <span>Cancel anytime</span>
          <span aria-hidden>·</span>
          <Link href="/data/billing" className="text-[#7C5CFF] hover:text-[#00D9FF]">
            Open billing →
          </Link>
        </div>
      </div>
    </section>
  );
}
