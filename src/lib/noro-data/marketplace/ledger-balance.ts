/**
 * Seller balance, commission split, and reconciliation helpers.
 * Figures are ledger-truth for marketplace shares — not proof of bank transfers.
 */

import { EXAMPLE_REVENUE_SHARE } from "./types";

export type CommissionSplit = {
  amountCents: number;
  commissionBps: number;
  platformFeeCents: number;
  netAmountCents: number;
};

/** Platform fee = floor(amount * bps / 10_000); seller net = amount − fee. */
export function calculateCommissionSplit(
  amountCents: number,
  commissionBps: number = EXAMPLE_REVENUE_SHARE.noroBps,
): CommissionSplit {
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    throw Object.assign(new Error("invalid_amount"), { code: "invalid_amount" });
  }
  const bps = Number.isFinite(commissionBps) ? Math.max(0, Math.min(10_000, Math.floor(commissionBps))) : EXAMPLE_REVENUE_SHARE.noroBps;
  const platformFeeCents = Math.floor((amountCents * bps) / 10_000);
  return {
    amountCents: Math.floor(amountCents),
    commissionBps: bps,
    platformFeeCents,
    netAmountCents: Math.floor(amountCents) - platformFeeCents,
  };
}

export type SellerSaleRow = {
  status: string;
  amountCents: number | null;
  platformFeeCents: number | null;
  netAmountCents: number | null;
};

export type SellerBalance = {
  /** COMPLETED gross volume still on books. */
  availableGrossCents: number;
  /** Seller net on COMPLETED sales. */
  availableNetCents: number;
  /** Platform fee on COMPLETED sales. */
  platformFeeCents: number;
  /** Gross volume moved to REFUNDED (no longer payable). */
  refundedGrossCents: number;
  /** PENDING_PAYMENT gross (not available). */
  pendingGrossCents: number;
  /** Always 0 until payouts are explicitly enabled and executed. */
  paidOutCents: number;
  /** availableNet − paidOut (held for future payout). */
  balanceCents: number;
  payoutsEnabled: false;
  balanced: boolean;
};

export function computeSellerBalance(
  rows: SellerSaleRow[],
  opts?: { paidOutCents?: number },
): SellerBalance {
  let availableGrossCents = 0;
  let availableNetCents = 0;
  let platformFeeCents = 0;
  let refundedGrossCents = 0;
  let pendingGrossCents = 0;

  for (const r of rows) {
    const amount = r.amountCents ?? 0;
    const fee = r.platformFeeCents ?? 0;
    const net = r.netAmountCents ?? 0;
    if (r.status === "COMPLETED") {
      availableGrossCents += amount;
      availableNetCents += net;
      platformFeeCents += fee;
    } else if (r.status === "REFUNDED") {
      refundedGrossCents += amount;
    } else if (r.status === "PENDING_PAYMENT") {
      pendingGrossCents += amount;
    }
  }

  const paidOutCents = Math.max(0, opts?.paidOutCents ?? 0);
  const balanceCents = availableNetCents - paidOutCents;

  return {
    availableGrossCents,
    availableNetCents,
    platformFeeCents,
    refundedGrossCents,
    pendingGrossCents,
    paidOutCents,
    balanceCents,
    payoutsEnabled: false,
    balanced: availableGrossCents === availableNetCents + platformFeeCents,
  };
}
