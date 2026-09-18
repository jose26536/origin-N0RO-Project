/**
 * Customer-funded premium enrichment.
 * Paid Apollo/Coresignal calls happen only after reserve succeeds.
 * Provider failure refunds the hold. No NORO-funded bulk enrichment.
 */
import {
  assertCustomerCanFund,
  buildMarginRecord,
  classifyProviderOutcome,
  decideProviderRoute,
  quoteForRoute,
  type ProviderOutcomeClass,
  type ProviderRoute,
} from "./cost-engine";
import { licenseForProvider, canPersistProvider } from "./licensing";
import { flattenNormalized } from "./router";
import type { NoroDataStore } from "./store";
import type { DataProvider, ProviderFetchResult } from "./types";

export type PremiumEstimate = {
  provider: string;
  capability: string;
  estimatedCostUsd: number;
  noroCredits: number;
  noroPriceUsd: number;
  marginFloorPct: number;
  sufficient: boolean;
  confirmRequired: true;
  note: string;
};

export type PremiumResult = {
  ok: boolean;
  route: ProviderRoute;
  outcome: ProviderOutcomeClass;
  providerCalls: number;
  data?: Record<string, unknown>;
  code?: string;
  message?: string;
  payment_required?: boolean;
  estimate?: PremiumEstimate;
  persisted: boolean;
};

const g = globalThis as unknown as {
  __noroPremiumUsage?: { apollo: number; coresignal: number; costUsd: number; charges: number; marginUsd: number };
};

export function premiumUsage() {
  if (!g.__noroPremiumUsage) {
    g.__noroPremiumUsage = { apollo: 0, coresignal: 0, costUsd: 0, charges: 0, marginUsd: 0 };
  }
  return g.__noroPremiumUsage;
}

export function resetPremiumUsage() {
  g.__noroPremiumUsage = { apollo: 0, coresignal: 0, costUsd: 0, charges: 0, marginUsd: 0 };
  return premiumUsage();
}

export function estimatePremium(opts: {
  provider: string;
  capability: string;
  estimatedCostUsd: number;
  catalogCredits: number;
  creditBalance: number;
}): PremiumEstimate {
  const quote = quoteForRoute({
    route: "PAID_UPSTREAM_CUSTOMER_FUNDED",
    catalogCredits: opts.catalogCredits,
    estimatedProviderCostUsd: opts.estimatedCostUsd,
  });
  return {
    provider: opts.provider,
    capability: opts.capability,
    estimatedCostUsd: opts.estimatedCostUsd,
    noroCredits: quote.credits,
    noroPriceUsd: quote.revenueEquivalentUsd,
    marginFloorPct: quote.marginFloorPct,
    sufficient: opts.creditBalance >= quote.credits,
    confirmRequired: true,
    note: "Estimate only. Confirm + prepaid balance required before a paid provider call.",
  };
}

export async function runPremiumEnrichment(opts: {
  store: NoroDataStore;
  accountId: string;
  keyId: string;
  requestId: string;
  endpoint: string;
  provider: DataProvider;
  input: Record<string, unknown>;
  catalogCredits: number;
  confirmPaid: boolean;
  persist?: (fields: Record<string, unknown>) => boolean | Promise<boolean>;
}): Promise<PremiumResult> {
  const usage = premiumUsage();
  const estimated = opts.provider.estimateCost(opts.input).amountUsd;
  const quote = quoteForRoute({
    route: "PAID_UPSTREAM_CUSTOMER_FUNDED",
    catalogCredits: opts.catalogCredits,
    estimatedProviderCostUsd: estimated,
  });
  const account = await opts.store.getAccount(opts.accountId);
  const balance = account?.creditBalance ?? 0;
  const estimate = estimatePremium({
    provider: opts.provider.id,
    capability: opts.endpoint,
    estimatedCostUsd: estimated,
    catalogCredits: opts.catalogCredits,
    creditBalance: balance,
  });

  if (!opts.confirmPaid) {
    return {
      ok: true,
      route: "EMPTY_HONEST",
      outcome: "EMPTY_HONEST",
      providerCalls: 0,
      persisted: false,
      estimate,
      message: "Premium enrichment requires explicit confirmation. Provider was not called.",
    };
  }

  if (quote.negativeMargin) {
    return {
      ok: false,
      route: "PROVIDER_LIMITED",
      outcome: "PROVIDER_LIMITED",
      providerCalls: 0,
      persisted: false,
      code: "negative_margin",
      message: "MARGIN_FLOOR. Refusing paid upstream that would sell below the configured floor.",
      estimate,
    };
  }

  const funded = assertCustomerCanFund(balance, quote.credits);
  if (!funded.ok) {
    return {
      ok: false,
      route: "PROVIDER_LIMITED",
      outcome: "PROVIDER_LIMITED",
      providerCalls: 0,
      persisted: false,
      code: "insufficient_credits",
      payment_required: true,
      message: funded.message,
      estimate,
    };
  }

  const reserved = await opts.store.reserveCredits({
    accountId: opts.accountId,
    credits: quote.credits,
    requestId: opts.requestId,
    endpoint: opts.endpoint,
  });
  if (!reserved.ok) {
    return {
      ok: false,
      route: "PROVIDER_LIMITED",
      outcome: "PROVIDER_LIMITED",
      providerCalls: 0,
      persisted: false,
      code: "insufficient_credits",
      payment_required: true,
      message:
        "PAYMENT_REQUIRED. Prepaid NORO balance cannot cover this acquisition. The paid provider was not called. NORO does not finance upstream usage.",
      estimate,
    };
  }

  let fetched: ProviderFetchResult;
  try {
    fetched = await opts.provider.fetch(opts.input);
  } catch (error) {
    await opts.store.refundHold(reserved.hold.id);
    return {
      ok: false,
      route: "PROVIDER_ERROR",
      outcome: "PROVIDER_ERROR",
      providerCalls: 1,
      persisted: false,
      code: "upstream_failure",
      message: error instanceof Error ? error.message : "provider_failed",
      estimate,
    };
  }

  if (opts.provider.id === "apollo") usage.apollo += 1;
  if (opts.provider.id === "coresignal") usage.coresignal += 1;

  if (!fetched.ok) {
    await opts.store.refundHold(reserved.hold.id);
    const outcome = classifyProviderOutcome({
      storeFresh: false,
      ok: false,
      code: fetched.code,
      paid: estimated > 0,
    });
    return {
      ok: false,
      route: decideProviderRoute({
        storeFresh: false,
        estimatedProviderCostUsd: estimated,
        providerLimited: outcome === "PROVIDER_LIMITED",
        providerError: outcome === "PROVIDER_ERROR",
      }),
      outcome,
      providerCalls: 1,
      persisted: false,
      code: fetched.code,
      message: fetched.message,
      estimate,
    };
  }

  const fields = flattenNormalized(fetched).data;
  const empty =
    (Array.isArray(fields.results) && fields.results.length === 0) ||
    (Array.isArray(fields.ids) && fields.ids.length === 0) ||
    (fields.name == null && fields.email == null && !fields.results && !fields.people);
  const paid = (fetched.costUsd ?? 0) > 0;
  const outcome = classifyProviderOutcome({
    storeFresh: false,
    ok: true,
    empty,
    paid,
  });
  const route = decideProviderRoute({
    storeFresh: false,
    estimatedProviderCostUsd: paid ? fetched.costUsd : 0,
    spendKind: paid ? "paid" : "free",
    empty,
  });

  const charged = empty ? 0 : quote.credits;
  if (charged < reserved.hold.credits) {
    await opts.store.grant(opts.accountId, reserved.hold.credits - charged, "reserve_unused");
  }
  await opts.store.settleHold(reserved.hold.id);

  const persistAllowed = canPersistProvider(opts.provider.id) && licenseForProvider(opts.provider.id).storagePolicy !== "do_not_store";
  let persisted = false;
  if (persistAllowed && !empty && opts.persist) {
    persisted = Boolean(await opts.persist(fields));
  }

  const margin = buildMarginRecord({
    customerId: opts.accountId,
    noroApiKeyId: opts.keyId,
    requestId: opts.requestId,
    endpoint: opts.endpoint,
    provider: opts.provider.id,
    origin: paid ? "REFRESH" : "SEARCH",
    providerUnits: fetched.quotaUnits ?? 0,
    providerCostUsd: paid ? fetched.costUsd : 0,
    customerCreditsCharged: charged,
    storeHit: false,
  });
  await opts.store.recordMargin(margin);
  usage.costUsd += margin.providerCostUsd;
  usage.charges += charged;
  usage.marginUsd += margin.grossMarginUsd;

  return {
    ok: true,
    route,
    outcome,
    providerCalls: 1,
    data: fields,
    persisted,
    estimate,
  };
}
