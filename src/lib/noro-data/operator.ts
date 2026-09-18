import { getStore } from "./store";
import { CANDIDATES, CAPABILITIES } from "./catalog";
import { PORTFOLIO_POLICY } from "./policy";
import { portfolioMetrics } from "./metrics";
import { providerEconomics } from "./economics";
import { operatorAlerts } from "./alerts";
import { runAcquisitionCatalog } from "./acquisition-agent";
import { MARKET_CATEGORY_AUDITS, NEXT_5_RECOMMENDED_SOURCES } from "./market-audit";
import { youtubeCredentialPresent } from "./secrets";
import { buildSourceRegistry, deferredSources, liveSources, metaStatus } from "./source-registry";
import { PRICING_POLICY } from "./pricing";

export async function operatorPayload() {
  const store = getStore();
  const metrics = await portfolioMetrics(store);
  const payments = await store.listPayments();
  const webhooks = await store.listWebhookEvents(40);
  const provider = await store.data.providerStats();
  const economics = await providerEconomics(store);
  const usage = await store.listAllUsage();
  const alerts = operatorAlerts({ usage, economics });
  return {
    ok: true as const,
    metrics: {
      ...metrics,
      providerFetches: provider.fetches,
      storeHits: provider.storeHits,
      providerCostUsd: provider.providerCostUsd,
      quotaUnits: provider.quotaUnits,
      cacheHitRatio: provider.cacheHitRatio,
      provider_calls_avoided: provider.storeHits,
      store_hit_ratio: provider.cacheHitRatio,
    },
    economics,
    alerts,
    pricing: PRICING_POLICY,
    sources: {
      registry: buildSourceRegistry(),
      live: liveSources().map((r) => r.endpoint),
      deferred: deferredSources().map((r) => r.endpoint),
      meta: metaStatus(),
    },
    acquisition: runAcquisitionCatalog(),
    marketAudit: MARKET_CATEGORY_AUDITS,
    nextSources: NEXT_5_RECOMMENDED_SOURCES,
    youtubeCredentialPresent: youtubeCredentialPresent(),
    flywheel: (await import("./intelligence")).getKnowledgeStore().flywheel(),
    ownedNetwork: {
      sources: (await import("./owned-network/sources")).OWNED_SOURCES.map((s) => ({
        sourceId: s.sourceId,
        status: s.status,
        bulkIngestAllowed: s.bulkIngestAllowed,
        commercialUseAllowed: s.commercialUseAllowed,
        notes: s.notes,
      })),
      report: (await import("./owned-network/corpus")).getOwnedCorpus().report(),
      ingest: (await import("./owned-network/ingest-runtime")).ingestSnapshot(),
      orchestrator: (await import("./owned-network/agents/orchestrator")).getOrchestrator().snapshot(),
      demand: (await import("./owned-network/demand")).topDemandCategories(),
    },
    mcpTools: (await import("./intelligence")).MCP_TOOL_CONTRACT,
    costEngine: (await import("./cost-engine")).getCostEngine().snapshot(),
    marginLedger: await store.listMarginLedger(50),
    noroSubsidyBudgetUsd: 0,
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
