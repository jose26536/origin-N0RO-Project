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
    cta: "Start Free Trial",
    popular: false,
    priceMonth: VERIFY_PAID_MONTHLY_USD,
    priceYear: VERIFY_PAID_MONTHLY_USD * 10,
    freeNote: `Free: ${VERIFY_FREE_LIMIT} verifications`,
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
    <section className="py-16 sm:py-24" id="pricing">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-8">
        <p className="noro-caption text-[#A8AABC]">Pricing</p>
        <h2 className="mt-3 text-[2rem] font-semibold leading-[1.3] text-white sm:text-[2.5rem] sm:font-bold">
          Clear products. Honest limits.
        </h2>
        <p className="mt-4 max-w-2xl text-[1.125rem] leading-[1.6] text-[#A8AABC]">
          Live TEST list prices from the product config. No credit card for the first Verify checks.
          Cancel paid plans anytime from billing.
        </p>

        <div className="mt-8 flex justify-center">
          <div
            className="relative inline-flex rounded-xl border p-1"
            style={{
              borderColor: "rgba(0,102,255,0.18)",
              background: "rgba(17,22,41,0.8)",
            }}
            role="group"
            aria-label="Billing interval"
          >
            <button
              type="button"
              onClick={() => setInterval("month")}
              className={`rounded-[10px] px-5 py-2.5 text-[13px] font-semibold transition-all duration-300 ${
                interval === "month"
                  ? "bg-[#0066FF] text-white shadow-[0_0_20px_rgba(0,102,255,0.35)]"
                  : "text-[#A8AABC] hover:text-white"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval("year")}
              className={`relative rounded-[10px] px-5 py-2.5 text-[13px] font-semibold transition-all duration-300 ${
                interval === "year"
                  ? "bg-[#0066FF] text-white shadow-[0_0_20px_rgba(0,102,255,0.35)]"
                  : "text-[#A8AABC] hover:text-white"
              }`}
            >
              Annual
              <span className="noro-caption ml-2 inline-flex rounded px-1.5 py-0.5 text-[10px] text-[#00D9FF]">
                2 months free
              </span>
            </button>
          </div>
        </div>
        {interval === "year" ? (
          <p className="mt-3 text-center text-xs text-[#6E7281]">
            Annual is presentation-only until yearly Stripe prices exist — checkout remains monthly.
          </p>
        ) : null}

        <div className="mt-10 grid justify-center gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {PRODUCTS.map((product) => {
            const price = interval === "year" ? product.priceYear : product.priceMonth;
            return (
              <article
                key={product.id}
                className={`noro-card relative flex h-full min-h-[400px] w-full max-w-[280px] flex-col p-6 ${
                  product.popular
                    ? "scale-[1.02] border-[rgba(0,102,255,0.55)] shadow-[0_0_24px_rgba(0,102,255,0.28)] xl:scale-105"
                    : ""
                }`}
              >
                {product.popular ? (
                  <span className="noro-chip noro-chip-official absolute -top-3 left-1/2 -translate-x-1/2">
                    Most popular
                  </span>
                ) : null}
                <p className="noro-caption text-[#A8AABC]">{product.name}</p>
                <p className="mt-3 text-sm leading-[1.5] text-[#A8AABC]">{product.tagline}</p>
                <div className="mt-6">
                  {price == null ? (
                    <p className="text-[2rem] font-semibold leading-none text-white">Usage</p>
                  ) : (
                    <p className="text-[2rem] font-semibold leading-none text-white">
                      ${price}
                      <span className="ml-1 text-sm font-normal text-[#6E7281]">
                        /{interval === "year" ? "year" : "month"}
                      </span>
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[#6E7281]">{product.freeNote}</p>
                  <p className="mt-1 text-xs text-[#6E7281]">{product.overage}</p>
                </div>
                <Link href={product.href} className="noro-btn noro-btn-primary mt-6 w-full">
                  {product.cta}
                </Link>
                <ul className="mt-6 space-y-2.5 text-sm text-[#A8AABC]">
                  {product.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#00D97E]" aria-hidden />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-[#6E7281]">
          <span>No credit card required for trial Verify checks</span>
          <span aria-hidden>·</span>
          <span>Cancel anytime</span>
          <span aria-hidden>·</span>
          <Link href="/data/billing" className="text-[#00D9FF] hover:text-white">
            Open billing →
          </Link>
        </div>
      </div>
    </section>
  );
}
