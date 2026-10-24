/**
 * Seller payout execution gate.
 *
 * Transfers are NEVER executed unless:
 * - NORO_MARKETPLACE_PAYOUTS_ENABLED is explicitly true, AND
 * - purchase mode is stripe_test (live marketplace mode is refused), AND
 * - a marketplace sk_test_ key is configured, AND
 * - Connect account id is present.
 *
 * Default: payouts_disabled. Do not invent successful payout evidence.
 */

import type Stripe from "stripe";
import { marketplacePurchaseMode } from "./commerce";
import { marketplaceStripeSecretKey } from "./stripe-checkout";
import type { MarketplaceDeps } from "./service";
import { getMarketplaceRepository } from "./repository";
import { getSellerConnectStatus } from "./connect";
import {
  calculateCommissionSplit,
  computeSellerBalance,
  type SellerSaleRow,
} from "./ledger-balance";
import { EXAMPLE_REVENUE_SHARE } from "./types";

export function marketplacePayoutsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NORO_MARKETPLACE_PAYOUTS_ENABLED ?? "0").trim().toLowerCase();
  if (!(raw === "1" || raw === "true" || raw === "on" || raw === "yes")) return false;
  // Never allow payouts when marketplace would be in a live-like path.
  if (marketplacePurchaseMode(env) === "disabled") return false;
  if (marketplacePurchaseMode(env) !== "stripe_test") return false;
  if (!marketplaceStripeSecretKey(env).configured) return false;
  return true;
}

export type PayoutAttemptResult =
  | {
      ok: false;
      code: string;
      message: string;
    }
  | {
      ok: true;
      transferId: string;
      amountCents: number;
      stripeAccountId: string;
      livemode: false;
      mode: "stripe_test";
    };

function repoOf(deps?: MarketplaceDeps) {
  return deps?.repo ?? getMarketplaceRepository();
}

/**
 * Attempt a seller payout (test mode only). Default env refuses.
 * Creates a Stripe Transfer to the connected account when all gates pass.
 */
export async function attemptSellerPayout(
  sellerAccountId: string,
  amountCents: number,
  deps?: MarketplaceDeps,
  env: NodeJS.ProcessEnv = process.env,
  client?: Pick<Stripe, "transfers">,
): Promise<PayoutAttemptResult> {
  if (!marketplacePayoutsEnabled(env)) {
    return {
      ok: false,
      code: "payouts_disabled",
      message:
        "Marketplace payouts are disabled. Set NORO_MARKETPLACE_PAYOUTS_ENABLED=1 only after A8 approval, with stripe_test mode and sk_test_ key. Live payouts remain off.",
    };
  }

  const key = marketplaceStripeSecretKey(env);
  if (!key.configured) {
    return { ok: false, code: key.reason, message: "Marketplace test Stripe key required for payouts." };
  }

  if (!Number.isFinite(amountCents) || amountCents < 100) {
    return {
      ok: false,
      code: "invalid_payout_amount",
      message: "Payout amount must be at least 100 cents.",
    };
  }

  const connect = await getSellerConnectStatus(sellerAccountId, deps);
  if (!connect.stripeAccountId) {
    return {
      ok: false,
      code: "connect_account_required",
      message: "Seller must complete Connect onboarding before any payout attempt.",
    };
  }

  // Recompute balance — never pay more than available net.
  const repo = repoOf(deps);
  const datasets = await repo.listDatasetsByOwner(sellerAccountId);
  const rows: SellerSaleRow[] = [];
  for (const d of datasets) {
    for (const p of await repo.listPurchasesForDataset(d.id)) {
      const split =
        p.amountCents == null
          ? null
          : calculateCommissionSplit(
              p.amountCents,
              d.commissionBps || EXAMPLE_REVENUE_SHARE.noroBps,
            );
      rows.push({
        status: p.status,
        amountCents: p.amountCents,
        platformFeeCents: split?.platformFeeCents ?? null,
        netAmountCents: split?.netAmountCents ?? null,
      });
    }
  }
  const balance = computeSellerBalance(rows);
  if (amountCents > balance.balanceCents) {
    return {
      ok: false,
      code: "insufficient_balance",
      message: `Requested ${amountCents} exceeds available balance ${balance.balanceCents}.`,
    };
  }

  const Stripe = (await import("stripe")).default;
  const stripe = client ?? new Stripe(key.key);
  const transfer = await stripe.transfers.create({
    amount: Math.floor(amountCents),
    currency: "usd",
    destination: connect.stripeAccountId,
    metadata: {
      noro_seller_account_id: sellerAccountId,
      noro_product: "marketplace_payout_test",
    },
  });

  if ((transfer as { livemode?: boolean }).livemode === true) {
    return {
      ok: false,
      code: "live_payout_refused",
      message: "Marketplace refused a live Stripe Transfer.",
    };
  }

  await repo.appendAudit({
    datasetId: null,
    actorAccountId: sellerAccountId,
    action: "payout_transfer_created",
    reason: JSON.stringify({
      transferId: transfer.id,
      amountCents: Math.floor(amountCents),
      stripeAccountId: connect.stripeAccountId,
      livemode: false,
      mode: "stripe_test",
    }),
    fromStatus: "balance",
    toStatus: "payout_initiated",
  });

  return {
    ok: true,
    transferId: transfer.id,
    amountCents: Math.floor(amountCents),
    stripeAccountId: connect.stripeAccountId,
    livemode: false,
    mode: "stripe_test",
  };
}
