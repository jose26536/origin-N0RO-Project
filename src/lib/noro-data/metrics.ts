import type { NoroDataStore } from "./store";
import { CAPABILITIES } from "./catalog";

export async function portfolioMetrics(store: NoroDataStore) {
  const usage = await store.listAllUsage();
  const ok = usage.filter((e) => e.status === "ok");
  const err = usage.filter((e) => e.status === "error");
  const lat = ok.map((e) => e.latencyMs).sort((a, b) => a - b);
  const p = (q: number) =>
    lat.length === 0 ? 0 : lat[Math.min(lat.length - 1, Math.floor(q * (lat.length - 1)))]!;

  const byEndpoint = CAPABILITIES.map((cap) => {
    const rows = usage.filter((e) => e.endpoint === cap.id);
    const hits = rows.filter((e) => e.status === "ok");
    const cost = hits.reduce((s, e) => s + e.cogsUsd, 0);
    const revenueAssumed = hits.reduce(
      (s, e) => s + e.credits * cap.sellingPricePerCallUsd.amountUsd,
      0,
    );
    return {
      id: cap.id,
      state: cap.state,
      requests: rows.length,
      errors: rows.filter((e) => e.status === "error").length,
      cacheHits: hits.filter((e) => e.cacheHit).length,
      costUsd: cost,
      assumedRevenueUsd: revenueAssumed,
      quotaExceeded: rows.filter((e) => e.errorCode === "insufficient_credits").length,
    };
  });

  const accounts = await store.listAccounts();
  const signups = accounts.length;
  const activated = new Set(usage.map((e) => e.accountId)).size;
  const converted = accounts.filter((a) => a.paidCentsLifetime > 0).length;
  const tickets = await store.listAllTickets();
  const responded = tickets.filter((t) => t.firstResponseAt);
  const responseMs = responded.map(
    (t) =>
      new Date(t.firstResponseAt!).getTime() - new Date(t.createdAt).getTime(),
  );
  const provider = await store.data.providerStats();

  return {
    requests: usage.length,
    errors: err.length,
    errorRate: usage.length === 0 ? 0 : err.length / usage.length,
    latencyP50: p(0.5),
    latencyP95: p(0.95),
    cacheHitRate: ok.length === 0 ? 0 : ok.filter((e) => e.cacheHit).length / ok.length,
    customerRequests: usage.length,
    customerCreditsConsumed: ok.reduce((s, e) => s + e.credits, 0),
    customer_credits_spent: ok.reduce((s, e) => s + e.credits, 0),
    provider_calls: provider.fetches,
    provider_calls_avoided: provider.storeHits,
    store_hit_ratio: provider.cacheHitRatio,
    failed_acquisitions: err.filter((e) =>
      ["upstream_failure", "provider_quota_exceeded", "invalid_credential", "providers_down"].includes(
        e.errorCode ?? "",
      ),
    ).length,
    providerRequests: provider.fetches,
    providerCost: provider.providerCostUsd,
    storeHits: provider.storeHits,
    refreshes: provider.fetches,
    quotaUnits: provider.quotaUnits,
    providerCacheHitRatio: provider.cacheHitRatio,
    estimatedGrossMargin:
      ok.length === 0
        ? 0
        : (ok.reduce((s, e) => s + e.credits * 0.0009, 0) -
            ok.reduce((s, e) => s + e.cogsUsd, 0)) /
          Math.max(ok.reduce((s, e) => s + e.credits * 0.0009, 0), 1e-9),
    costPerRequest:
      ok.length === 0 ? 0 : ok.reduce((s, e) => s + e.cogsUsd, 0) / ok.length,
    signups,
    activationRate: signups === 0 ? 0 : activated / signups,
    freeToPaidConversionRate: signups === 0 ? 0 : converted / signups,
    payingCustomers: converted,
    milestoneTarget: 10,
    supportTickets: tickets.length,
    supportResponseMsP50:
      responseMs.length === 0
        ? null
        : [...responseMs].sort((a, b) => a - b)[Math.floor(responseMs.length / 2)]!,
    byEndpoint,
    accounts: accounts.map((a) => ({
      id: a.id,
      email: a.email,
      plan: a.plan,
      credits: a.creditBalance,
      paidCentsLifetime: a.paidCentsLifetime,
      expansionFlag: a.expansionFlag,
      external: a.external,
    })),
  };
}
