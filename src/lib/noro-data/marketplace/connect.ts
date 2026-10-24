/**
 * Stripe Connect prep for marketplace sellers (TEST MODE ONLY).
 *
 * Creates Express accounts + Account Links when a marketplace test key is present.
 * Does NOT transfer funds, enable live payouts, or claim banking verification success.
 * Real payouts remain blocked until A7/A8 operator approval.
 */

import { publicSiteOrigin } from "@/lib/noro-data/billing";
import type Stripe from "stripe";
import { sellerMayOperate } from "./policy";
import { getMarketplaceRepository } from "./repository";
import { marketplaceStripeSecretKey } from "./stripe-checkout";
import type { MarketplaceDeps } from "./service";
import type { MarketplaceRepository } from "./types";

export type ConnectPayoutReadiness = {
  payoutsEnabled: false;
  connectIntegrated: boolean;
  testModeOnly: true;
  stripeKeyConfigured: boolean;
  keyBlocker: string | null;
  requirements: string[];
  expectedFeesNote: string;
  legalAndBusinessPrerequisites: string[];
};

/** Static checklist — no fabricated verification status. */
export function marketplaceConnectReadiness(
  env: NodeJS.ProcessEnv = process.env,
): ConnectPayoutReadiness {
  const key = marketplaceStripeSecretKey(env);
  return {
    payoutsEnabled: false,
    connectIntegrated: true,
    testModeOnly: true,
    stripeKeyConfigured: key.configured,
    keyBlocker: key.configured ? null : key.reason,
    requirements: [
      "Stripe Connect platform enabled on the Stripe account (Express recommended).",
      "Marketplace test secret: NORO_MARKETPLACE_STRIPE_SECRET_KEY=sk_test_… (never sk_live_ for marketplace).",
      "Dedicated marketplace webhook secret + Dashboard endpoint (test mode).",
      "Seller identity: legal name, business type, country, tax ID where required by Stripe.",
      "Bank account / debit card for payouts collected via Stripe-hosted onboarding (not by N0RO).",
      "Platform Terms of Service + Connected Account agreement acceptance.",
      "Explicit A7 (live payments) + A8 (payouts) approvals before any live Connect or transfers.",
      "Finance reconciliation: COMPLETED − REFUNDED − disputes = transferable balance.",
    ],
    expectedFeesNote:
      "Platform commission example: 15% (noroBps=1500). Stripe processing fees (typically ~2.9% + $0.30 USD card; Connect/payout fees per Stripe pricing) are additional and reduce N0RO margin unless passed through. Exact live fees depend on country, card brand, and Connect pricing — confirm in Stripe Dashboard before activation.",
    legalAndBusinessPrerequisites: [
      "Marketplace terms + seller agreement covering redistribution rights and chargebacks.",
      "Privacy policy covering buyer/seller personal data.",
      "Tax reporting path (e.g. 1099-K / local equivalent) via Stripe or counsel.",
      "Refund/dispute clawback policy (see DISPUTE_CHARGEBACK_RUNBOOK.md).",
      "Business entity + beneficial ownership information for the N0RO platform Stripe account.",
    ],
  };
}

function repoOf(deps?: MarketplaceDeps): MarketplaceRepository {
  return deps?.repo ?? getMarketplaceRepository();
}

async function assertApprovedSeller(accountId: string, deps?: MarketplaceDeps) {
  const profile = await repoOf(deps).getProfileByAccount(accountId);
  const gate = sellerMayOperate(profile);
  if (!gate.ok) {
    throw Object.assign(new Error(gate.code), { code: gate.code, message: gate.message });
  }
  return profile!;
}

function parseConnectAudit(reason: string): {
  stripeAccountId?: string;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
  status?: string;
} | null {
  try {
    const parsed = JSON.parse(reason) as Record<string, unknown>;
    if (typeof parsed.stripeAccountId !== "string") return null;
    return {
      stripeAccountId: parsed.stripeAccountId,
      chargesEnabled: Boolean(parsed.chargesEnabled),
      payoutsEnabled: Boolean(parsed.payoutsEnabled),
      detailsSubmitted: Boolean(parsed.detailsSubmitted),
      status: typeof parsed.status === "string" ? parsed.status : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSellerConnectStatus(accountId: string, deps?: MarketplaceDeps) {
  const repo = repoOf(deps);
  const events = await repo.listAudit(null);
  const connectEvents = events
    .filter((e) => e.actorAccountId === accountId && e.action.startsWith("connect_"))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = connectEvents[0];
  const parsed = latest ? parseConnectAudit(latest.reason) : null;
  const readiness = marketplaceConnectReadiness();
  return {
    accountId,
    payoutStatus: "not_integrated" as const,
    payoutsEnabled: false as const,
    connectOnboardingStatus: parsed?.status || (parsed?.stripeAccountId ? "created" : "not_started"),
    stripeAccountId: parsed?.stripeAccountId || null,
    chargesEnabled: parsed?.chargesEnabled ?? false,
    detailsSubmitted: parsed?.detailsSubmitted ?? false,
    readiness,
    note: "Payouts remain disabled. Connect onboarding is test-prep only until A7/A8 approval.",
  };
}

async function stripeClient(env: NodeJS.ProcessEnv = process.env): Promise<Stripe> {
  const status = marketplaceStripeSecretKey(env);
  if (!status.configured) {
    throw Object.assign(new Error(status.reason), { code: status.reason || "stripe_unconfigured" });
  }
  const Stripe = (await import("stripe")).default;
  return new Stripe(status.key);
}

/**
 * Start or resume Stripe Connect Express onboarding for an approved seller (test mode).
 * Never enables platform payouts; never uses live keys.
 */
export async function startSellerConnectOnboarding(
  accountId: string,
  deps?: MarketplaceDeps,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{
  stripeAccountId: string;
  onboardingUrl: string;
  payoutsEnabled: false;
  mode: "stripe_test";
}> {
  await assertApprovedSeller(accountId, deps);
  const readiness = marketplaceConnectReadiness(env);
  if (!readiness.stripeKeyConfigured) {
    throw Object.assign(new Error(readiness.keyBlocker || "stripe_unconfigured"), {
      code: readiness.keyBlocker || "stripe_unconfigured",
      message:
        "Provide NORO_MARKETPLACE_STRIPE_SECRET_KEY (sk_test_…) before Connect test onboarding.",
    });
  }

  const repo = repoOf(deps);
  const existing = await getSellerConnectStatus(accountId, deps);
  const stripe = await stripeClient(env);
  const origin = publicSiteOrigin(env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_APP_URL);

  let stripeAccountId = existing.stripeAccountId;
  if (!stripeAccountId) {
    const account = await stripe.accounts.create({
      type: "express",
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
      metadata: {
        noro_seller_account_id: accountId,
        noro_product: "marketplace_connect_prep",
      },
    });
    if ((account as { livemode?: boolean }).livemode === true) {
      throw Object.assign(new Error("live_connect_refused"), { code: "live_connect_refused" });
    }
    stripeAccountId = account.id;
    await repo.appendAudit({
      datasetId: null,
      actorAccountId: accountId,
      action: "connect_account_created",
      reason: JSON.stringify({
        stripeAccountId,
        status: "created",
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        livemode: false,
      }),
      fromStatus: null,
      toStatus: "connect_created",
    });
  }

  const link = await stripe.accountLinks.create({
    account: stripeAccountId,
    refresh_url: `${origin}/data/marketplace?connect=refresh`,
    return_url: `${origin}/data/marketplace?connect=return`,
    type: "account_onboarding",
  });

  await repo.appendAudit({
    datasetId: null,
    actorAccountId: accountId,
    action: "connect_onboarding_link_created",
    reason: JSON.stringify({
      stripeAccountId,
      status: "onboarding_link_created",
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
      livemode: false,
    }),
    fromStatus: "connect_created",
    toStatus: "connect_onboarding",
  });

  return {
    stripeAccountId,
    onboardingUrl: link.url,
    payoutsEnabled: false,
    mode: "stripe_test",
  };
}

/**
 * Refresh Connect account flags from Stripe (test). Does not enable N0RO payouts.
 */
export async function refreshSellerConnectStatus(
  accountId: string,
  deps?: MarketplaceDeps,
  env: NodeJS.ProcessEnv = process.env,
) {
  await assertApprovedSeller(accountId, deps);
  const existing = await getSellerConnectStatus(accountId, deps);
  if (!existing.stripeAccountId) {
    return existing;
  }
  const stripe = await stripeClient(env);
  const account = await stripe.accounts.retrieve(existing.stripeAccountId);
  if ((account as { livemode?: boolean }).livemode === true) {
    throw Object.assign(new Error("live_connect_refused"), { code: "live_connect_refused" });
  }
  const repo = repoOf(deps);
  const payload = {
    stripeAccountId: account.id,
    status: account.details_submitted ? "details_submitted" : "onboarding_incomplete",
    chargesEnabled: Boolean(account.charges_enabled),
    payoutsEnabled: Boolean(account.payouts_enabled),
    detailsSubmitted: Boolean(account.details_submitted),
    livemode: false,
    noroPayoutsEnabled: false,
  };
  await repo.appendAudit({
    datasetId: null,
    actorAccountId: accountId,
    action: "connect_status_refreshed",
    reason: JSON.stringify(payload),
    fromStatus: existing.connectOnboardingStatus,
    toStatus: payload.status,
  });
  return {
    ...existing,
    connectOnboardingStatus: payload.status,
    chargesEnabled: payload.chargesEnabled,
    detailsSubmitted: payload.detailsSubmitted,
    payoutStatus: "not_integrated" as const,
    payoutsEnabled: false as const,
    note: "Stripe account flags refreshed. N0RO seller payouts remain disabled until A7/A8.",
  };
}
