import type { IntelligencePlanId, NoroProductId } from "./types";
import { PRODUCT_ROUTE_MAP } from "./architecture";
import { quoteAcquisition, PRICING_POLICY } from "./pricing";
import {
  buildSourceRegistry,
  type SourceAvailability,
  type SourceLaunchStatus,
  type SourceRegistryRow,
} from "./source-registry";

export type { IntelligencePlanId, NoroProductId };

export const ABSOLUTE_MINIMUM_MARGIN_PCT = 50;

export const NORO_PRODUCTS = [
  {
    id: "api" as const,
    name: "NORO API",
    tagline: "One API for company data, history, signals, enrichment and intelligence.",
    customer: "Developers, AI agents, applications",
    job: "API key → documentation → playground → request → response → usage.",
    model: "$59/month subscription · 2-day trial · card required",
    href: "/data/api",
    nav: PRODUCT_ROUTE_MAP.api.nav,
  },
  {
    id: "leads" as const,
    name: "NORO Leads",
    tagline: "Find the right companies and people, then turn data into conversations.",
    customer: "Sales, growth, founders, agencies, recruiters",
    job: "Discover → enrich → verify → list → cold email → inbox → pipeline.",
    model: "$39/month subscription · 2-day trial · card required",
    href: "/data/leads",
    nav: PRODUCT_ROUTE_MAP.leads.nav,
  },
  {
    id: "intelligence" as const,
    name: "NORO Intelligence",
    tagline: "Ask, research and monitor companies and markets on the historical graph.",
    customer: "Founders, analysts, investors, strategy and research teams",
    job: "Ask AI → research → company intelligence → signals → changes → watchlists.",
    model: "$39/month subscription · 2-day trial · card required",
    href: "/data/intelligence",
    nav: PRODUCT_ROUTE_MAP.intelligence.nav,
  },
] as const;

export function productById(id: string | null | undefined) {
  return NORO_PRODUCTS.find((p) => p.id === id) ?? null;
}

export function productFromPath(pathname: string): NoroProductId | null {
  if (pathname.startsWith("/data/leads")) return "leads";
  if (pathname.startsWith("/data/intelligence")) return "intelligence";
  if (
    pathname.startsWith("/data/api") ||
    pathname.startsWith("/data/docs") ||
    pathname.startsWith("/data/playground")
  ) {
    return "api";
  }
  return null;
}

/**
 * customerPrice = max(configured NORO price, providerCost / (1 - minMargin))
 * 50% is a floor, not a ceiling. Value prices may be higher.
 */
export function quoteCustomerPrice(opts: {
  configuredPriceUsd: number;
  providerCostUsd: number;
  minimumMarginPct?: number;
}) {
  const floor = Math.max(
    ABSOLUTE_MINIMUM_MARGIN_PCT,
    opts.minimumMarginPct ?? PRICING_POLICY.marginFloorPct,
  );
  const providerCostUsd = Math.max(0, opts.providerCostUsd);
  const infra = PRICING_POLICY.infraAllowanceUsd + PRICING_POLICY.riskBufferUsd;
  const covered = providerCostUsd + infra;
  const minFromFloor = floor >= 100 ? covered : covered / Math.max(1 - floor / 100, 0.01);
  const customerPriceUsd = Math.max(opts.configuredPriceUsd, minFromFloor);
  const credits = Math.max(1, Math.ceil(customerPriceUsd / PRICING_POLICY.creditValueUsd - 1e-12));
  const revenue = credits * PRICING_POLICY.creditValueUsd;
  const grossMarginUsd = revenue - covered;
  const grossMarginPercent = revenue <= 0 ? null : grossMarginUsd / revenue;
  const quote = quoteAcquisition({
    catalogCredits: credits,
    estimatedProviderCostUsd: providerCostUsd,
  });
  return {
    customerPriceUsd,
    credits: quote.credits,
    providerCostUsd,
    infraUsd: infra,
    minimumMarginPct: floor,
    grossMarginUsd,
    grossMarginPercent,
    belowFloor: (grossMarginPercent ?? 0) + 1e-12 < ABSOLUTE_MINIMUM_MARGIN_PCT / 100,
    kind: "ASSUMPTION" as const,
    note: "50% is the absolute floor. Configured NORO price may be higher. Not market-validated WTP.",
  };
}

/** Leads result prices. Value-based; never automatically cut to cost × 2. */
export const LEADS_VALUE_PRICES_USD = {
  company_discovery: 0.002,
  person_discovery: 0.005,
  company_profile: 0.15,
  contact_enrichment: 0.2,
  full_lead: 0.25,
} as const;

export function quoteLeadResult(kind: keyof typeof LEADS_VALUE_PRICES_USD, providerCostUsd: number) {
  return quoteCustomerPrice({
    configuredPriceUsd: LEADS_VALUE_PRICES_USD[kind],
    providerCostUsd,
    minimumMarginPct: ABSOLUTE_MINIMUM_MARGIN_PCT,
  });
}

export const INTELLIGENCE_PLANS = [
  {
    id: "trial" as const,
    name: "Trial",
    monthlyUsd: 0,
    watchlists: 1,
    historyDays: 14,
    trends: true,
    rankings: true,
    signals: true,
    exports: false,
    team: false,
    apiAllowance: false,
    kind: "ASSUMPTION" as const,
    note: "Limited preview. Not market-validated.",
  },
  {
    id: "pro" as const,
    name: "Pro",
    monthlyUsd: 39,
    watchlists: 10,
    historyDays: 90,
    trends: true,
    rankings: true,
    signals: true,
    exports: true,
    team: false,
    apiAllowance: true,
    kind: "ASSUMPTION" as const,
    note: "Aligned to live NORO Intelligence list price ($39/mo).",
  },
  {
    id: "business" as const,
    name: "Business",
    monthlyUsd: null as number | null,
    watchlists: 50,
    historyDays: 365,
    trends: true,
    rankings: true,
    signals: true,
    exports: true,
    team: true,
    apiAllowance: true,
    kind: "ASSUMPTION" as const,
    note: "Not a self-serve public list price. Public Intelligence is $39/mo (live Stripe).",
  },
  {
    id: "enterprise" as const,
    name: "Enterprise",
    monthlyUsd: null as number | null,
    watchlists: 500,
    historyDays: 3650,
    trends: true,
    rankings: true,
    signals: true,
    exports: true,
    team: true,
    apiAllowance: true,
    kind: "ASSUMPTION" as const,
    note: "Custom contract. Not self-serve.",
  },
] as const;

export function intelligencePlanById(id: string | null | undefined) {
  return INTELLIGENCE_PLANS.find((p) => p.id === id) ?? INTELLIGENCE_PLANS[0]!;
}

export const ONBOARDING_CHOICES = [
  { id: "api" as const, title: "Build with APIs", body: "One noro_ key, playground, docs, usage." },
  { id: "leads" as const, title: "Find leads", body: "Search companies and people. Enrich on demand." },
  {
    id: "intelligence" as const,
    title: "Track trends and intelligence",
    body: "History, signals, rankings, watchlists.",
  },
] as const;

export type CommercialSourceState = "Available" | "Limited" | "Deferred" | "Blocked";

export function commercialSourceState(row: {
  availability: SourceAvailability;
  status: SourceLaunchStatus;
  commercialUseStatus: string;
  credentialStatus: string;
}): CommercialSourceState {
  if (row.availability === "GREEN" || row.status === "LIVE" || row.status === "FREE") {
    return "Available";
  }
  if (row.status === "PAID" || row.availability === "YELLOW" || row.availability === "PAID_PROVIDER") {
    return row.credentialStatus === "missing" ? "Limited" : "Limited";
  }
  if (row.availability === "CREDENTIAL_BLOCKED") return "Blocked";
  if (
    row.availability === "DISABLED" ||
    row.availability === "BYOK_ONLY" ||
    row.availability === "LEGAL_REVIEW" ||
    row.commercialUseStatus === "deferred"
  ) {
    return "Deferred";
  }
  return "Deferred";
}

export type CommercialSourceCard = {
  source: string;
  state: CommercialSourceState;
  endpoints: string[];
  notes: string;
  credentialAvailable: boolean;
  historicalTrackingAllowed: boolean;
};

/** One card per integration. Never upgrades TikTok/X/Reddit/Meta to Available. */
export function commercialSourceCatalog(env?: NodeJS.ProcessEnv): CommercialSourceCard[] {
  const rows = buildSourceRegistry(env);
  const bySource = new Map<string, SourceRegistryRow[]>();
  for (const row of rows) {
    const list = bySource.get(row.source) ?? [];
    list.push(row);
    bySource.set(row.source, list);
  }
  const rank: Record<CommercialSourceState, number> = {
    Blocked: 0,
    Deferred: 1,
    Limited: 2,
    Available: 3,
  };
  return [...bySource.entries()].map(([source, list]) => {
    const states = list.map(commercialSourceState);
    const worst = states.reduce((a, b) => (rank[a] <= rank[b] ? a : b), states[0]!);
    const best = states.reduce((a, b) => (rank[a] >= rank[b] ? a : b), states[0]!);
    const socialLocked = /^(tiktok|x|reddit|meta_)/.test(source);
    const state = socialLocked && best === "Available" ? "Deferred" : best === "Available" && worst === "Blocked" ? "Limited" : best;
    const notes = list.map((r) => r.notes).find(Boolean) ?? "";
    return {
      source,
      state: socialLocked ? (best === "Available" ? "Deferred" : worst === "Blocked" ? "Blocked" : "Deferred") : state,
      endpoints: [...new Set(list.map((r) => r.endpoint))],
      notes,
      credentialAvailable: list.some((r) => r.credentialAvailable),
      historicalTrackingAllowed: list.some((r) => r.historicalTrackingAllowed),
    };
  });
}

export function isNoroProductId(value: unknown): value is NoroProductId {
  return value === "api" || value === "leads" || value === "intelligence";
}

export function isIntelligencePlanId(value: unknown): value is IntelligencePlanId {
  return value === "trial" || value === "pro" || value === "business" || value === "enterprise";
}
