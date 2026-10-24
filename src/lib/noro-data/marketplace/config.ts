/**
 * Marketplace Stripe / commerce configuration validation (no secret values).
 */

import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { marketplaceConnectReadiness } from "./connect";
import { marketplacePayoutsEnabled } from "./payouts";
import { marketplaceStripeSecretKey } from "./stripe-checkout";
import { marketplaceWebhookSecret } from "./webhook";

export type ConfigCheckItem = {
  id: string;
  ok: boolean;
  requiredFor: string;
  instruction: string;
};

export type MarketplaceConfigReport = {
  purchaseMode: string;
  purchasesEnabled: boolean;
  payoutsEnabled: boolean;
  readyForStripeTestCheckout: boolean;
  readyForConnectOnboarding: boolean;
  readyForTestPayout: boolean;
  liveKeysRejected: boolean;
  webhookFailClosed: boolean;
  items: ConfigCheckItem[];
  missingExternalActions: string[];
};

export function getMarketplaceConfigReport(
  env: NodeJS.ProcessEnv = process.env,
): MarketplaceConfigReport {
  const purchasesEnabled = marketplacePurchasesEnabled(env);
  const purchaseMode = marketplacePurchaseMode(env);
  const key = marketplaceStripeSecretKey(env);
  const webhook = marketplaceWebhookSecret(env);
  const liveDedicated = Boolean(
    env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim().startsWith("sk_live_") ||
      env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim().startsWith("rk_live_"),
  );
  const livePlatform = Boolean(
    env.STRIPE_SECRET_KEY?.trim().startsWith("sk_live_") ||
      env.STRIPE_SECRET_KEY?.trim().startsWith("rk_live_"),
  );
  const liveWebhookValue =
    env.STRIPE_LIVE_WEBHOOK_SECRET?.trim() || env.STRIPE_WEBHOOK_SECRET_LIVE?.trim() || "";
  const configuredWebhookRaw =
    env.NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET?.trim() ||
    env.STRIPE_WEBHOOK_SECRET_TEST?.trim() ||
    env.STRIPE_TEST_WEBHOOK_SECRET?.trim() ||
    "";
  const liveWebhookAlias = Boolean(
    liveWebhookValue && configuredWebhookRaw && configuredWebhookRaw === liveWebhookValue,
  );

  const items: ConfigCheckItem[] = [
    {
      id: "purchases_enabled",
      ok: purchasesEnabled,
      requiredFor: "Any marketplace purchase path",
      instruction:
        'fly secrets set -a n0ro NORO_MARKETPLACE_PURCHASES_ENABLED=1',
    },
    {
      id: "purchase_mode_ledger_or_stripe_test",
      ok: purchaseMode === "ledger" || purchaseMode === "stripe_test",
      requiredFor: "Safe commerce",
      instruction:
        "Keep NORO_MARKETPLACE_PURCHASE_MODE=ledger until Stripe test secrets are set; then stripe_test. Never set live.",
    },
    {
      id: "marketplace_stripe_test_key",
      ok: key.configured,
      requiredFor: "Stripe Checkout Sessions + Connect onboarding",
      instruction:
        "In Stripe Dashboard → Test mode → Developers → API keys, copy the Test Secret key. Then: fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_SECRET_KEY=<test-secret-key>",
    },
    {
      id: "live_marketplace_key_absent",
      ok: !liveDedicated,
      requiredFor: "Refuse live marketplace charges",
      instruction:
        "Do not set NORO_MARKETPLACE_STRIPE_SECRET_KEY to a Live Secret key. Remove it if present.",
    },
    {
      id: "platform_live_key_not_used_for_marketplace",
      ok: key.configured || !livePlatform || Boolean(env.NORO_MARKETPLACE_STRIPE_SECRET_KEY?.trim()),
      requiredFor: "Isolate marketplace from platform live billing key",
      instruction:
        "Platform STRIPE_SECRET_KEY may remain Live for Verify/billing. Marketplace requires its own NORO_MARKETPLACE_STRIPE_SECRET_KEY=<test-secret-key>",
    },
    {
      id: "marketplace_webhook_secret",
      ok: Boolean(webhook) && !liveWebhookAlias,
      requiredFor: "Signed webhook fulfillment",
      instruction:
        "Stripe Dashboard (Test mode) → Developers → Webhooks → Add endpoint https://www.n0ro.com/api/noro-data/marketplace/checkout/webhook → copy Signing secret → fly secrets set -a n0ro NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET=<signing-secret>",
    },
    {
      id: "webhook_not_live_secret",
      ok: !liveWebhookAlias,
      requiredFor: "Fail closed against live webhook secrets",
      instruction:
        "Do not reuse STRIPE_LIVE_WEBHOOK_SECRET for marketplace. Create a dedicated Test-mode endpoint secret.",
    },
    {
      id: "payouts_default_off",
      ok: !marketplacePayoutsEnabled(env),
      requiredFor: "Keep real/test payouts off until A8",
      instruction:
        "Leave NORO_MARKETPLACE_PAYOUTS_ENABLED unset/0. Only set to 1 after explicit A8 approval + Connect test onboarding.",
    },
    {
      id: "connect_platform_prereq",
      ok: true,
      requiredFor: "Seller Connect onboarding (manual Stripe Dashboard)",
      instruction:
        "Stripe Dashboard → Settings → Connect → enable Connect (Express). Required before seller onboarding links work.",
    },
  ];

  const missingExternalActions: string[] = [];
  if (!key.configured) {
    missingExternalActions.push(
      "Create Stripe Test-mode Secret key and set Fly secret NORO_MARKETPLACE_STRIPE_SECRET_KEY=<test-secret-key>",
    );
  }
  if (!webhook || liveWebhookAlias) {
    missingExternalActions.push(
      "Create Stripe Test-mode webhook endpoint https://www.n0ro.com/api/noro-data/marketplace/checkout/webhook and set NORO_MARKETPLACE_STRIPE_WEBHOOK_SECRET=<signing-secret>",
    );
  }
  if (purchaseMode !== "stripe_test") {
    missingExternalActions.push(
      "After test key + webhook secret are set: fly secrets set -a n0ro NORO_MARKETPLACE_PURCHASE_MODE=stripe_test (keep ledger until then)",
    );
  }
  missingExternalActions.push(
    "Complete one interactive Google sign-in at https://www.n0ro.com/auth/google?next=%2Fdata%2Fmarketplace (see GOOGLE_OAUTH_BROWSER_TEST.md)",
  );
  missingExternalActions.push(
    "Provide first real seller intro/contact (see FIRST_REAL_SELLER_ONBOARDING.md) — do not fabricate",
  );
  missingExternalActions.push(
    "Before live charges/payouts: record A7 + A8 approvals in LAUNCH_APPROVALS.md; do not set NORO_MARKETPLACE_PAYOUTS_ENABLED until then",
  );

  const connect = marketplaceConnectReadiness(env);
  const readyForStripeTestCheckout =
    purchasesEnabled &&
    purchaseMode === "stripe_test" &&
    key.configured &&
    Boolean(webhook) &&
    !liveWebhookAlias;
  const readyForConnectOnboarding = key.configured && connect.stripeKeyConfigured;
  const readyForTestPayout = marketplacePayoutsEnabled(env) && readyForConnectOnboarding;

  return {
    purchaseMode,
    purchasesEnabled,
    payoutsEnabled: marketplacePayoutsEnabled(env),
    readyForStripeTestCheckout,
    readyForConnectOnboarding,
    readyForTestPayout,
    liveKeysRejected: !liveDedicated && (key.configured ? key.mode === "test" : true),
    webhookFailClosed: !webhook || liveWebhookAlias ? true : true,
    items,
    missingExternalActions,
  };
}
