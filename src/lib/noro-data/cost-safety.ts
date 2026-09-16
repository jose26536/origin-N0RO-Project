import { quoteAcquisition, type CostQuote } from "./pricing";
import type { CapabilitySpec } from "./types";

export type HoldStatus = "held" | "settled" | "refunded";

export type CreditHold = {
  id: string;
  accountId: string;
  requestId: string;
  credits: number;
  status: HoldStatus;
  createdAt: string;
};

export function quoteCapability(spec: CapabilitySpec, estimatedProviderCostUsd?: number): CostQuote {
  return quoteAcquisition({
    catalogCredits: spec.credits,
    estimatedProviderCostUsd: estimatedProviderCostUsd ?? spec.internalCogsUsd.amountUsd,
  });
}

/** Fail closed: do not call upstream if the quote cannot cover cost+infra+buffer+floor. */
export function assertEconomicallySafe(quote: CostQuote): { ok: true } | { ok: false; code: string; message: string } {
  if (quote.negativeMargin) {
    return {
      ok: false,
      code: "negative_margin_block",
      message: "This acquisition would violate the configured gross-margin floor. Upstream was not called.",
    };
  }
  if (quote.credits < 1) {
    return {
      ok: false,
      code: "negative_margin_block",
      message: "Quote produced zero credits. Fail closed.",
    };
  }
  return { ok: true };
}
