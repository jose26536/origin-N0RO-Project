/**
 * ProviderCostRouter — customer-funded acquisition.
 *
 * NORO never subsidizes paid upstream from its own funds.
 * The requesting customer's prepaid NORO balance must cover
 * customer_price >= upstream_cost + infra + margin
 * before any paid provider call.
 *
 * Provider credits and NORO customer credits are separate ledgers.
 */
import { CircuitBreaker } from "./circuit";
import { PRICING_POLICY, quoteAcquisition, type CostQuote } from "./pricing";

export type ProviderRoute =
  | "STORE_HIT"
  | "DERIVED"
  | "FREE_SOURCE"
  | "PAID_UPSTREAM_CUSTOMER_FUNDED"
  | "EMPTY_HONEST"
  | "PROVIDER_LIMITED"
  | "PROVIDER_ERROR";

/** Ordered production router. Cheapest legally permitted source that satisfies the request. */
export const PROVIDER_ROUTE_ORDER = [
  "STORE_HIT",
  "DERIVED",
  "FREE_SOURCE",
  "PAID_UPSTREAM_CUSTOMER_FUNDED",
  "EMPTY_HONEST",
] as const;

export type ProviderOutcomeClass =
  | "STORE_HIT"
  | "FREE_SOURCE"
  | "PAID_UPSTREAM_CUSTOMER_FUNDED"
  | "EMPTY_HONEST"
  | "PROVIDER_LIMITED"
  | "PROVIDER_ERROR";

export type ProviderSpendKind = "free" | "trial" | "paid" | "synthetic";

export type MarginRecord = {
  customerId: string;
  noroApiKeyId: string;
  requestId: string;
  endpoint: string;
  provider: string;
  origin: string;
  providerUnits: number;
  providerCostUsd: number;
  customerCreditsCharged: number;
  customerRevenueUsd: number;
  grossMarginUsd: number;
  grossMarginPercent: number | null;
  storeHit: boolean;
  timestamp: string;
};

export type RouterTelemetry = {
  provider: string;
  capability: string;
  estimatedCostUsd: number;
  actualCostUsd: number;
  customerChargeCredits: number;
  grossMarginUsd: number;
  latencyMs: number;
  storeHit: boolean;
  failure: boolean;
  fallbackReason: string | null;
  route: ProviderRoute;
  outcome: ProviderOutcomeClass;
};

export type CostEngineConfig = {
  killSwitch: boolean;
  /** Per customer request: max paid collects (not a NORO bulk buy). */
  maxPaidUnitsPerRequest: number;
};

export function defaultCostEngineConfig(env: NodeJS.ProcessEnv = process.env): CostEngineConfig {
  return {
    killSwitch: env.NORO_DATA_PROVIDER_KILL_SWITCH === "1",
    maxPaidUnitsPerRequest: Math.max(1, Number(env.NORO_DATA_MAX_PAID_UNITS_PER_REQUEST ?? "3") || 3),
  };
}

export function decideProviderRoute(opts: {
  storeFresh: boolean;
  derived?: boolean;
  estimatedProviderCostUsd: number;
  spendKind?: ProviderSpendKind;
  empty?: boolean;
  providerLimited?: boolean;
  providerError?: boolean;
}): ProviderRoute {
  if (opts.storeFresh) return "STORE_HIT";
  if (opts.derived) return "DERIVED";
  if (opts.providerError) return "PROVIDER_ERROR";
  if (opts.providerLimited) return "PROVIDER_LIMITED";
  if (opts.empty) return "EMPTY_HONEST";
  if (opts.spendKind === "free" || opts.estimatedProviderCostUsd <= 0) return "FREE_SOURCE";
  return "PAID_UPSTREAM_CUSTOMER_FUNDED";
}

export function classifyProviderOutcome(opts: {
  storeFresh: boolean;
  providerId?: string;
  ok: boolean;
  code?: string;
  empty?: boolean;
  paid?: boolean;
}): ProviderOutcomeClass {
  if (opts.storeFresh) return "STORE_HIT";
  if (!opts.ok) {
    if (opts.code === "plan_blocked" || opts.code === "provider_unconfigured" || opts.code === "paid_units_capped") {
      return "PROVIDER_LIMITED";
    }
    return "PROVIDER_ERROR";
  }
  if (opts.empty) return "EMPTY_HONEST";
  if (opts.paid) return "PAID_UPSTREAM_CUSTOMER_FUNDED";
  return "FREE_SOURCE";
}

export function quoteForRoute(opts: {
  route: ProviderRoute;
  catalogCredits: number;
  estimatedProviderCostUsd: number;
}): CostQuote {
  const providerCost =
    opts.route === "STORE_HIT" ||
    opts.route === "DERIVED" ||
    opts.route === "FREE_SOURCE" ||
    opts.route === "EMPTY_HONEST" ||
    opts.route === "PROVIDER_LIMITED" ||
    opts.route === "PROVIDER_ERROR"
      ? 0
      : Math.max(0, opts.estimatedProviderCostUsd);
  return quoteAcquisition({
    catalogCredits: opts.catalogCredits,
    estimatedProviderCostUsd: providerCost,
  });
}

export function assertCustomerCanFund(
  creditBalance: number,
  requiredCredits: number,
): { ok: true } | { ok: false; code: "insufficient_credits"; message: string } {
  if (creditBalance >= requiredCredits && requiredCredits >= 1) return { ok: true };
  return {
    ok: false,
    code: "insufficient_credits",
    message:
      "PAYMENT_REQUIRED. Prepaid NORO balance cannot cover this acquisition. The paid provider was not called. NORO does not finance upstream usage.",
  };
}

export function buildMarginRecord(opts: {
  customerId: string;
  noroApiKeyId: string;
  requestId: string;
  endpoint: string;
  provider: string;
  origin: string;
  providerUnits?: number;
  providerCostUsd: number;
  customerCreditsCharged: number;
  storeHit: boolean;
  timestamp?: string;
}): MarginRecord {
  const customerRevenueUsd = opts.customerCreditsCharged * PRICING_POLICY.creditValueUsd;
  const providerCostUsd = Math.max(0, opts.providerCostUsd);
  const grossMarginUsd = customerRevenueUsd - providerCostUsd;
  const grossMarginPercent =
    customerRevenueUsd <= 0 ? null : grossMarginUsd / customerRevenueUsd;
  return {
    customerId: opts.customerId,
    noroApiKeyId: opts.noroApiKeyId,
    requestId: opts.requestId,
    endpoint: opts.endpoint,
    provider: opts.provider,
    origin: opts.origin,
    providerUnits: opts.providerUnits ?? 0,
    providerCostUsd,
    customerCreditsCharged: opts.customerCreditsCharged,
    customerRevenueUsd,
    grossMarginUsd,
    grossMarginPercent,
    storeHit: opts.storeHit,
    timestamp: opts.timestamp ?? new Date().toISOString(),
  };
}

export function createCostEngine(opts?: { config?: Partial<CostEngineConfig>; env?: NodeJS.ProcessEnv }) {
  const config: CostEngineConfig = { ...defaultCostEngineConfig(opts?.env), ...opts?.config };
  const breakers = new Map<string, CircuitBreaker>();

  function breaker(id: string) {
    let existing = breakers.get(id);
    if (!existing) {
      existing = new CircuitBreaker(5, 30_000);
      breakers.set(id, existing);
    }
    return existing;
  }

  return {
    config,
    decideProviderRoute,
    classifyProviderOutcome,
    quoteForRoute,
    assertCustomerCanFund,
    buildMarginRecord,
    breakerOpen: (id: string) => breaker(id).open,
    recordSuccess(providerId: string) {
      breaker(providerId).success();
    },
    recordFailure(providerId: string) {
      breaker(providerId).fail();
    },
    snapshot() {
      return {
        killSwitch: config.killSwitch,
        maxPaidUnitsPerRequest: config.maxPaidUnitsPerRequest,
        noroSubsidyBudgetUsd: 0,
        note: "NORO does not subsidize paid upstream. Customers fund acquisition from prepaid credits.",
      };
    },
  };
}

export type CostEngine = ReturnType<typeof createCostEngine>;

export const ProviderCostRouter = {
  decide: decideProviderRoute,
  classify: classifyProviderOutcome,
  quote: quoteForRoute,
  assertCustomerCanFund,
  buildMarginRecord,
  order: PROVIDER_ROUTE_ORDER,
};

const g = globalThis as unknown as { __noroCostEngine?: CostEngine };

export function getCostEngine(): CostEngine {
  if (!g.__noroCostEngine) g.__noroCostEngine = createCostEngine();
  return g.__noroCostEngine;
}

export function resetCostEngine(engine?: CostEngine) {
  g.__noroCostEngine = engine ?? createCostEngine();
  return g.__noroCostEngine;
}
