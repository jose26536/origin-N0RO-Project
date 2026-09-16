import type {
  DataProvider,
  DataProviderHealth,
  ProviderFetchResult,
} from "../types";

/**
 * Local synthetic provider. Never calls a paid vendor. Used to prove
 * estimate → reserve → settle → refund and negative-margin fail-closed.
 */
export function createPaidSimProvider(): DataProvider {
  let requests = 0;
  let errors = 0;
  const provider: DataProvider = {
    id: "paid-sim",
    capabilityId: "sim.paid",
    supports: (action) => action === "paid",
    estimateCost(input) {
      const amount = Number(input.forceCostUsd ?? 0.01);
      return {
        amountUsd: Number.isFinite(amount) ? Math.max(0, amount) : 0.01,
        kind: "ASSUMPTION",
        note: "Synthetic. No vendor invoice.",
      };
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      if (input.fail === true || input.fail === "true") {
        errors += 1;
        return {
          ok: false,
          code: "upstream_failure",
          message: "paid-sim forced failure. No vendor was called.",
          retryable: false,
        };
      }
      const cost = provider.estimateCost(input).amountUsd;
      return {
        ok: true,
        raw: { simulated: true },
        normalized: {
          fields: {
            simulated: { provenance: "raw", value: true },
            note: {
              provenance: "raw",
              value: "Synthetic paid-cost path. No real upstream money was spent.",
            },
            providerCostUsd: { provenance: "raw", value: cost },
          },
        },
        costUsd: cost,
        costKind: "ASSUMPTION",
        quotaUnits: 0,
      };
    },
    normalize: () => ({ fields: {} }),
    async health(): Promise<DataProviderHealth> {
      return "up";
    },
    usage: () => ({ requests, errors }),
  };
  return provider;
}
