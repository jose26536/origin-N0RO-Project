import { CREDIT_PACKS } from "./policy";
import { intelligencePlanById } from "./products";
import { getStore } from "./store";

const TEST_NOTICE = "TEST MODE — No live charges. Stripe test keys only.";

export function publicSiteOrigin(candidate?: string) {
  const raw = (candidate || "").trim();
  if (raw && /^https:\/\//i.test(raw) && !/0\.0\.0\.0|127\.0\.0\.1|localhost/i.test(raw)) {
    return raw.replace(/\/$/, "");
  }
  const fromEnv = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  ).trim();
  if (fromEnv && !/0\.0\.0\.0|127\.0\.0\.1|localhost/i.test(fromEnv)) {
    return fromEnv.replace(/\/$/, "");
  }
  return "https://n0ro.com";
}

export function stripeMode(): "test" | "live" | "unset" {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (!key) return "unset";
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) return "test";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "live";
  return "unset";
}

export function billingStatus() {
  const mode = stripeMode();
  return {
    mode,
    live: false,
    notice: TEST_NOTICE,
    configured: mode === "test",
    blocked: mode !== "test" ? (mode === "live" ? "live_key_refused" : "stripe_unconfigured") : null,
  };
}

function packById(id: string) {
  return CREDIT_PACKS.find((p) => p.id === id);
}

async function stripeClient() {
  if (stripeMode() !== "test") return null;
  const Stripe = (await import("stripe")).default;
  return new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
}

export async function createCreditCheckout(opts: {
  accountId: string;
  packId: string;
  origin: string;
}) {
  const status = billingStatus();
  if (!status.configured) {
    return { ok: false as const, code: status.blocked ?? "stripe_unconfigured", message: TEST_NOTICE };
  }
  const pack = packById(opts.packId);
  if (!pack) return { ok: false as const, code: "unknown_pack", message: "Unknown credit pack" };
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured", message: TEST_NOTICE };
  const origin = publicSiteOrigin(opts.origin);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    success_url: `${origin}/data/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/data/billing?billing=cancel`,
    metadata: {
      noro_account_id: opts.accountId,
      noro_pack_id: pack.id,
      noro_credits: String(pack.credits),
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: pack.priceUsd * 100,
          product_data: {
            name: `NORO Data ${pack.credits.toLocaleString()} credits (TEST)`,
            description: pack.note,
          },
        },
      },
    ],
  });
  if (!session.url) {
    return { ok: false as const, code: "checkout_failed", message: "Stripe did not return a URL" };
  }
  return { ok: true as const, url: session.url, sessionId: session.id, mode: "test" as const };
}

export async function applyIntelligenceSubscription(opts: {
  stripeEventId: string;
  accountId: string;
  planId: string;
}) {
  const plan = intelligencePlanById(opts.planId);
  if (plan.id === "enterprise") {
    return { ok: false as const, code: "enterprise_not_self_serve" };
  }
  if (plan.id === "trial") {
    const store = getStore();
    await store.setIntelligencePlan(opts.accountId, "trial");
    return { ok: true as const, granted: true, duplicate: false, planId: "trial" as const };
  }
  const store = getStore();
  const existing = await store.listPayments();
  const duplicate = existing.some((p) => p.stripeEventId === opts.stripeEventId);
  await store.setIntelligencePlan(opts.accountId, plan.id);
  if (!duplicate) {
    await store.grantPayment({
      accountId: opts.accountId,
      packId: `intel_${plan.id}`,
      credits: 0,
      amountCents: Math.round((plan.monthlyUsd ?? 0) * 100),
      stripeEventId: opts.stripeEventId,
      mode: "test",
    });
  }
  return { ok: true as const, granted: !duplicate, duplicate, planId: plan.id };
}

export async function createIntelligenceCheckout(opts: {
  accountId: string;
  planId: string;
  origin: string;
}) {
  const status = billingStatus();
  if (!status.configured) {
    return { ok: false as const, code: status.blocked ?? "stripe_unconfigured", message: TEST_NOTICE };
  }
  const plan = intelligencePlanById(opts.planId);
  if (plan.id === "trial") {
    await getStore().setIntelligencePlan(opts.accountId, "trial");
    return { ok: true as const, url: null, activated: "trial" as const, mode: "test" as const };
  }
  if (plan.id === "enterprise" || plan.monthlyUsd == null) {
    return { ok: false as const, code: "enterprise_not_self_serve", message: "Enterprise is a negotiated contract." };
  }
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured", message: TEST_NOTICE };
  const origin = publicSiteOrigin(opts.origin);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    success_url: `${origin}/data/intelligence?tab=billing&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/data/intelligence?tab=billing&billing=cancel`,
    metadata: {
      noro_account_id: opts.accountId,
      noro_product: "intelligence",
      noro_intelligence_plan: plan.id,
    },
    subscription_data: {
      metadata: {
        noro_account_id: opts.accountId,
        noro_product: "intelligence",
        noro_intelligence_plan: plan.id,
      },
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          recurring: { interval: "month" },
          unit_amount: Math.round(plan.monthlyUsd * 100),
          product_data: {
            name: `NORO Intelligence ${plan.name} (TEST)`,
            description: plan.note,
          },
        },
      },
    ],
  });
  if (!session.url) {
    return { ok: false as const, code: "checkout_failed", message: "Stripe did not return a URL" };
  }
  return { ok: true as const, url: session.url, sessionId: session.id, mode: "test" as const };
}

export async function applyVerifiedStripePayment(opts: {
  stripeEventId: string;
  accountId: string;
  packId: string;
  amountCents: number;
}) {
  const pack = packById(opts.packId);
  if (!pack) return { ok: false as const, code: "unknown_pack" };
  const store = getStore();
  const result = await store.grantPayment({
    accountId: opts.accountId,
    packId: pack.id,
    credits: pack.credits,
    amountCents: opts.amountCents || pack.priceUsd * 100,
    stripeEventId: opts.stripeEventId,
    mode: "test",
  });
  return { ok: true as const, ...result, credits: pack.credits };
}

type StripeMetaObject = {
  id: string;
  livemode?: boolean;
  payment_status?: string;
  status?: string;
  payment_intent?: string | { id?: string } | null;
  amount_total?: number;
  amount_received?: number;
  amount?: number;
  metadata?: Record<string, string> | null;
};

function paymentIntentId(value: StripeMetaObject["payment_intent"]): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.id ?? "";
}

async function grantFromStripeObject(
  obj: StripeMetaObject,
  expectedAccountId?: string,
) {
  if (obj.livemode) {
    return { ok: false as const, code: "live_key_refused" };
  }
  const paid =
    obj.payment_status === "paid" ||
    obj.payment_status === "no_payment_required" ||
    obj.status === "succeeded" ||
    obj.status === "paid" ||
    obj.status === "active";
  if (!paid) {
    return { ok: false as const, code: "not_paid", paymentStatus: obj.payment_status ?? obj.status };
  }
  const accountId = obj.metadata?.noro_account_id ?? "";
  const packId = obj.metadata?.noro_pack_id ?? "";
  const intelPlan = obj.metadata?.noro_intelligence_plan ?? "";
  if (intelPlan) {
    if (!accountId) return { ok: false as const, code: "missing_metadata" };
    if (expectedAccountId && expectedAccountId !== accountId) {
      return { ok: false as const, code: "account_mismatch" };
    }
    const eventId = paymentIntentId(obj.payment_intent) || obj.id;
    const applied = await applyIntelligenceSubscription({
      stripeEventId: eventId,
      accountId,
      planId: intelPlan,
    });
    if (!applied.ok) return applied;
    return {
      ok: true as const,
      provenance: "VERIFIED_EXTERNAL_PAYMENT" as const,
      providerEventId: eventId,
      granted: applied.granted,
      duplicate: applied.duplicate,
      credits: 0,
      planId: applied.planId,
    };
  }
  if (!accountId || !packId) {
    return { ok: false as const, code: "missing_metadata" };
  }
  if (expectedAccountId && expectedAccountId !== accountId) {
    return { ok: false as const, code: "account_mismatch" };
  }
  const eventId = paymentIntentId(obj.payment_intent) || obj.id;
  const applied = await applyVerifiedStripePayment({
    stripeEventId: eventId,
    accountId,
    packId,
    amountCents: obj.amount_total ?? obj.amount_received ?? obj.amount ?? 0,
  });
  if (!applied.ok) return applied;
  return {
    ok: true as const,
    provenance: "VERIFIED_EXTERNAL_PAYMENT" as const,
    providerEventId: eventId,
    granted: applied.granted,
    duplicate: applied.duplicate,
    credits: applied.credits,
  };
}

export async function confirmCheckoutSession(sessionId: string, expectedAccountId?: string) {
  if (stripeMode() !== "test") {
    return { ok: false as const, code: "stripe_unconfigured" };
  }
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured" };
  const id = sessionId.trim();
  if (!id) return { ok: false as const, code: "missing_session" };
  if (id.startsWith("pi_")) {
    const pi = await stripe.paymentIntents.retrieve(id);
    return grantFromStripeObject(pi as StripeMetaObject, expectedAccountId);
  }
  const session = await stripe.checkout.sessions.retrieve(id);
  return grantFromStripeObject(session as StripeMetaObject, expectedAccountId);
}

export async function handleStripeWebhook(rawBody: string, signature: string | null) {
  if (stripeMode() !== "test") return { ok: false as const, code: "stripe_unconfigured" };
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return { ok: false as const, code: "webhook_unconfigured" };
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured" };
  const event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  const store = getStore();
  const record = async (outcome: string) => {
    await store.recordWebhookEvent({
      stripeEventId: event.id,
      type: event.type,
      livemode: Boolean(event.livemode),
      outcome,
    });
  };
  if (event.livemode) {
    await record("live_key_refused");
    return { ok: false as const, code: "live_key_refused" };
  }
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "payment_intent.succeeded" &&
    event.type !== "customer.subscription.updated" &&
    event.type !== "invoice.paid"
  ) {
    await record("ignored");
    return { ok: true as const, ignored: event.type };
  }
  const obj = event.data.object as StripeMetaObject;
  if (event.type === "checkout.session.completed") {
    obj.payment_status = obj.payment_status ?? "paid";
  }
  if (event.type === "payment_intent.succeeded") {
    obj.status = obj.status ?? "succeeded";
  }
  if (event.type === "customer.subscription.updated" || event.type === "invoice.paid") {
    obj.payment_status = obj.payment_status ?? "paid";
    if (obj.status === "active") obj.payment_status = "paid";
  }
  const applied = await grantFromStripeObject(obj);
  if (!applied.ok) {
    await record(applied.code);
    if (applied.code === "not_paid") return { ok: true as const, ignored: "unpaid" };
    return applied;
  }
  await record(applied.duplicate ? "duplicate" : "granted");
  return {
    ok: true as const,
    granted: applied.granted,
    duplicate: applied.duplicate,
    credits: applied.credits,
    eventId: event.id,
    provenance: applied.provenance,
  };
}
