import type { NoroDataStore } from "./store";
import { CAPABILITIES } from "./catalog";
import type { EvidenceKind } from "./types";

export type ProviderEconomicsRow = {
  providerId: string;
  customer_requests: number;
  provider_requests: number;
  store_hits: number;
  cache_hit_ratio: number;
  provider_cost: { amountUsd: number; kind: EvidenceKind; note: string };
  quota_units: number;
  credits_charged: number;
  revenue_estimate: { amountUsd: number; kind: EvidenceKind; note: string };
  gross_margin_estimate: { ratio: number | null; kind: EvidenceKind; note: string };
};

export type EconomicsSnapshot = {
  customer_requests: number;
  provider_requests: number;
  store_hits: number;
  cache_hit_ratio: number;
  quota_units: number;
  measured_provider_cost_usd: number;
  measured_provider_cost_kind: EvidenceKind;
  credits_charged: number;
  revenue_estimate_usd: number;
  gross_margin_estimate: number | null;
  byProvider: ProviderEconomicsRow[];
};

const CREDIT_USD = 0.0009;

export async function providerEconomics(store: NoroDataStore): Promise<EconomicsSnapshot> {
  const usage = await store.listAllUsage();
  const ok = usage.filter((e) => e.status === "ok");
  const stats = await store.data.providerStats();
  const priceByEndpoint = new Map<string, number>(
    CAPABILITIES.map((c) => [c.id, c.sellingPricePerCallUsd.amountUsd]),
  );

  const providers = new Set<string>([
    ...ok.map((e) => e.provider),
    ...Object.keys(stats.byProvider),
  ]);

  const byProvider: ProviderEconomicsRow[] = [...providers]
    .filter((id) => id && id !== "gateway")
    .map((providerId) => {
      const rows = ok.filter((e) => e.provider === providerId);
      const ps = stats.byProvider[providerId] ?? {
        fetches: 0,
        storeHits: 0,
        quotaUnits: 0,
        providerCostUsd: 0,
      };
      const served = ps.fetches + ps.storeHits;
      const credits = rows.reduce((s, e) => s + e.credits, 0);
      const revenue = rows.reduce(
        (s, e) => s + e.credits * (priceByEndpoint.get(e.endpoint) ?? CREDIT_USD),
        0,
      );
      const costKind: EvidenceKind = providerId === "youtube" ? "FACT" : "ASSUMPTION";
      return {
        providerId,
        customer_requests: rows.length,
        provider_requests: ps.fetches,
        store_hits: ps.storeHits,
        cache_hit_ratio: served === 0 ? 0 : ps.storeHits / served,
        provider_cost: {
          amountUsd: ps.providerCostUsd,
          kind: costKind,
          note:
            providerId === "youtube"
              ? "FACT $0 within YouTube Data API v3 free daily quota. Quota units are the scarce resource."
              : "ASSUMPTION infra COGS recorded on fetches.",
        },
        quota_units: ps.quotaUnits,
        credits_charged: credits,
        revenue_estimate: {
          amountUsd: revenue,
          kind: "ASSUMPTION",
          note: "credits × catalog list price; not realized Stripe revenue",
        },
        gross_margin_estimate: {
          ratio: revenue <= 0 ? null : (revenue - ps.providerCostUsd) / revenue,
          kind: costKind,
          note: "Estimated list-price margin. Not claimed as measured Stripe profit.",
        },
      };
    });

  const revenue = ok.reduce(
    (s, e) => s + e.credits * (priceByEndpoint.get(e.endpoint) ?? CREDIT_USD),
    0,
  );
  const served = stats.fetches + stats.storeHits;

  return {
    customer_requests: usage.length,
    provider_requests: stats.fetches,
    store_hits: stats.storeHits,
    cache_hit_ratio: served === 0 ? 0 : stats.storeHits / served,
    quota_units: stats.quotaUnits,
    measured_provider_cost_usd: stats.providerCostUsd,
    measured_provider_cost_kind: "ASSUMPTION",
    credits_charged: ok.reduce((s, e) => s + e.credits, 0),
    revenue_estimate_usd: revenue,
    gross_margin_estimate: revenue <= 0 ? null : (revenue - stats.providerCostUsd) / revenue,
    byProvider,
  };
}
