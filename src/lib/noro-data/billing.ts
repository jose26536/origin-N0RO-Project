import { CREDIT_PACKS } from "./policy";
import { getStore } from "./store";

const TEST_NOTICE = "TEST MODE — No live charges. Stripe test keys only.";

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
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    success_url: `${opts.origin}/data/console?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${opts.origin}/data/console?billing=cancel`,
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

export async function confirmCheckoutSession(sessionId: string) {
  if (stripeMode() !== "test") {
    return { ok: false as const, code: "stripe_unconfigured" };
  }
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured" };
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") {
    return { ok: false as const, code: "not_paid", paymentStatus: session.payment_status };
  }
  const accountId = session.metadata?.noro_account_id ?? "";
  const packId = session.metadata?.noro_pack_id ?? "";
  if (!accountId || !packId) {
    return { ok: false as const, code: "missing_metadata" };
  }
  const eventId = String(session.payment_intent || session.id);
  const applied = await applyVerifiedStripePayment({
    stripeEventId: eventId,
    accountId,
    packId,
    amountCents: session.amount_total ?? 0,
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

export async function handleStripeWebhook(rawBody: string, signature: string | null) {
  if (stripeMode() !== "test") return { ok: false as const, code: "stripe_unconfigured" };
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return { ok: false as const, code: "webhook_unconfigured" };
  const stripe = await stripeClient();
  if (!stripe) return { ok: false as const, code: "stripe_unconfigured" };
  const event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  if (event.type !== "checkout.session.completed") {
    return { ok: true as const, ignored: event.type };
  }
  const session = event.data.object as {
    id: string;
    payment_status?: string;
    payment_intent?: string;
    amount_total?: number;
    metadata?: Record<string, string>;
  };
  if (session.payment_status && session.payment_status !== "paid") {
    return { ok: true as const, ignored: "unpaid" };
  }
  const accountId = session.metadata?.noro_account_id ?? "";
  const packId = session.metadata?.noro_pack_id ?? "";
  if (!accountId || !packId) return { ok: false as const, code: "missing_metadata" };
  const applied = await applyVerifiedStripePayment({
    stripeEventId: String(session.payment_intent || session.id),
    accountId,
    packId,
    amountCents: session.amount_total ?? 0,
  });
  if (!applied.ok) return applied;
  return { ok: true as const, granted: applied.granted, duplicate: applied.duplicate, credits: applied.credits, eventId: event.id };
}
