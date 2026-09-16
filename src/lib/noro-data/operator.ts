import { getStore } from "./store";
import { CANDIDATES, CAPABILITIES } from "./catalog";
import { PORTFOLIO_POLICY } from "./policy";
import { portfolioMetrics } from "./metrics";
import { providerEconomics } from "./economics";
import { runAcquisitionCatalog } from "./acquisition-agent";
import { MARKET_CATEGORY_AUDITS, NEXT_5_RECOMMENDED_SOURCES } from "./market-audit";
import { youtubeCredentialPresent } from "./secrets";

export async function operatorPayload() {
  const store = getStore();
  const metrics = await portfolioMetrics(store);
  const payments = await store.listPayments();
  const webhooks = await store.listWebhookEvents(40);
  const provider = await store.data.providerStats();
  const economics = await providerEconomics(store);
  return {
    ok: true as const,
    metrics: {
      ...metrics,
      providerFetches: provider.fetches,
      storeHits: provider.storeHits,
      providerCostUsd: provider.providerCostUsd,
      quotaUnits: provider.quotaUnits,
      cacheHitRatio: provider.cacheHitRatio,
    },
    economics,
    acquisition: runAcquisitionCatalog(),
    marketAudit: MARKET_CATEGORY_AUDITS,
    nextSources: NEXT_5_RECOMMENDED_SOURCES,
    youtubeCredentialPresent: youtubeCredentialPresent(),
    payments: payments.map((p) => ({
      id: p.id,
      accountId: p.accountId,
      packId: p.packId,
      credits: p.credits,
      amountCents: p.amountCents,
      mode: p.mode,
      createdAt: p.createdAt,
    })),
    webhooks: webhooks.map((w) => ({
      type: w.type,
      livemode: w.livemode,
      outcome: w.outcome,
      createdAt: w.createdAt,
    })),
    capabilities: CAPABILITIES,
    candidates: CANDIDATES,
    policy: PORTFOLIO_POLICY,
    kill: await store.listKill(),
    tickets: await store.listAllTickets(),
  };
}
