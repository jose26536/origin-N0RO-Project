/**
 * Public NORO subscription catalog — Stripe LIVE list prices.
 * UI must display these amounts. Checkout continues to use configured Stripe price IDs
 * / existing billing helpers; this module does not invent packs or usage claims.
 */

export const NORO_TRIAL = {
  days: 2,
  amountTodayUsd: 0,
  cardRequired: true,
  autoBillAfterTrial: true,
  disclosure: "$0 today · 2-day free trial · Card required · Then monthly unless canceled",
  cta: "Start Free Trial",
} as const;

export type NoroSubscriptionProductId = "verify" | "api" | "intelligence" | "leads";

export type NoroSubscriptionProduct = {
  id: NoroSubscriptionProductId;
  name: string;
  tagline: string;
  href: string;
  monthlyUsd: number;
  livePriceId: string;
  accent: string;
  features: string[];
  popular?: boolean;
};

export const NORO_SUBSCRIPTIONS: readonly NoroSubscriptionProduct[] = [
  {
    id: "verify",
    name: "Verify",
    tagline: "Company identity verification against official sources",
    href: "/verify",
    monthlyUsd: 39,
    livePriceId: "price_1UKH9mRqPdHqbYeAxUNmQKJP",
    accent: "#00C853",
    features: [
      "Official registry sources",
      "Per-field confidence & status",
      "Evidence on every field",
      "Public verify path",
    ],
  },
  {
    id: "api",
    name: "API",
    tagline: "Developer intelligence API with provenance",
    href: "/data/api",
    monthlyUsd: 59,
    livePriceId: "price_1UKmqFRqPdHqbYeAELa6DWNl",
    accent: "#2E7FFF",
    features: [
      "Live company endpoints",
      "API keys & playground",
      "Usage visibility",
      "Source-backed responses",
    ],
  },
  {
    id: "intelligence",
    name: "Intelligence",
    tagline: "AI research command with grounded answers",
    href: "/data/intelligence",
    monthlyUsd: 39,
    livePriceId: "price_1UKmqrRqPdHqbYeAcjQxMatp",
    accent: "#7C5CFF",
    features: [
      "Answers from stored evidence, with sources",
      "AI analysis that cites that evidence",
      "Watchlists & change alerts",
      "Graph-backed research",
    ],
  },
  {
    id: "leads",
    name: "Leads",
    tagline: "Qualified B2B prospects with evidence",
    href: "/data/leads",
    monthlyUsd: 39,
    livePriceId: "price_1UKmrdRqPdHqbYeANubS9aIa",
    accent: "#00D9FF",
    features: [
      "Qualified company matches",
      "Evidence-backed reasoning",
      "Lists & pipeline",
      "Match explanation",
    ],
  },
] as const;

export function subscriptionById(id: NoroSubscriptionProductId) {
  return NORO_SUBSCRIPTIONS.find((p) => p.id === id)!;
}

export function trialThenPriceLine(monthlyUsd: number) {
  return `$0 today · 2-day trial · Card required · Then $${monthlyUsd}/month unless canceled`;
}
