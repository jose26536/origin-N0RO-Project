import { LIVE_LAUNCH_CATALOG, type LaunchProduct } from "./launch-catalog";
import { LAUNCH_OFFERS } from "./launch-offers";
import { CREDIT_PACKS } from "./policy";
import { intelligencePlanById } from "./products";
import type Stripe from "stripe";
import { getStore } from "./store";
import { applyBillingObservation, bindBillingCustomer, bindCheckout, createBillingContract, getBillingContract, getBillingCustomer, launchContracts, retireExpiredCheckout, activeLaunchContract } from "./billing-repository";
import { productReturnPath } from "./trial-onboarding";
import type { BillingContract, BillingMode, BillingObservation } from "./billing-state";
import {
  LIVE_VERIFY_PRICE_ID,
  VERIFY_MONTHLY_USD,
  VERIFY_PRODUCT_NAME,
  verifyPriceIdForMode,
  verifyProductIdForMode,
} from "./verify/catalog";

const TEST_NOTICE = "TEST MODE — No live charges. Stripe test keys only.";
const LIVE_BLOCKED_NOTICE =
  "Live Stripe checkout is prepared but not enabled. FIRST_REAL_PAYMENT = FIRST_REAL_CUSTOMER. Set NORO_STRIPE_LIVE_CHECKOUT_ENABLED=true only with live keys after operator authorization.";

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

function liveCheckoutEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED ?? "").trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

export function billingStatus() {
  const mode = stripeMode();
  if (mode === "test") {
    return {
      mode,
      live: false,
      notice: TEST_NOTICE,
      configured: true,
      blocked: null as string | null,
      verifyPriceId: verifyPriceIdForMode("test"),
    };
  }
  if (mode === "live") {
    const enabled = liveCheckoutEnabled();
    return {
      mode,
      live: enabled,
      notice: enabled ? "LIVE MODE — real charges enabled by operator flag." : LIVE_BLOCKED_NOTICE,
      configured: enabled,
      blocked: enabled ? null : "live_checkout_disabled",
      verifyPriceId: verifyPriceIdForMode("live"),
      liveVerifyPriceId: LIVE_VERIFY_PRICE_ID,
    };
  }
  return {
    mode,
    live: false,
    notice: TEST_NOTICE,
    configured: false,
    blocked: "stripe_unconfigured" as string | null,
    verifyPriceId: null as string | null,
  };
}

/** Legacy secret is explicitly TEST-only. LIVE never falls back to it. */
export function webhookSecretForMode(mode = stripeMode(), env: NodeJS.ProcessEnv = process.env) {
  if (mode === "test") return env.STRIPE_TEST_WEBHOOK_SECRET?.trim() || env.STRIPE_WEBHOOK_SECRET_TEST?.trim() || env.STRIPE_WEBHOOK_SECRET?.trim() || null;
  if (mode === "live") {
    const primary = env.STRIPE_LIVE_WEBHOOK_SECRET?.trim();
    const alias = env.STRIPE_WEBHOOK_SECRET_LIVE?.trim();
    const secret = primary || alias;
    if (primary && alias && primary !== alias) return null;
    if (!secret || secret === env.STRIPE_TEST_WEBHOOK_SECRET?.trim() || secret === env.STRIPE_WEBHOOK_SECRET_TEST?.trim() || secret === env.STRIPE_WEBHOOK_SECRET?.trim()) return null;
    return secret;
  }
  return null;
}

export function webhookSecretConfiguration() {
  return {
    test: process.env.STRIPE_TEST_WEBHOOK_SECRET?.trim() ? "explicit" : process.env.STRIPE_WEBHOOK_SECRET?.trim() ? "legacy_test_only" : "missing",
    live: webhookSecretForMode("live") ? "explicit" : "missing_or_conflicting",
  };
}

async function stripeClient() {
  if (stripeMode() === "unset") throw new Error("stripe_unconfigured");
  const Stripe = (await import("stripe")).default;
  return new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
}

function ref(value: unknown): string {
  return typeof value === "string" ? value : value && typeof value === "object" && "id" in value ? String(value.id) : "";
}
function fail(code: string, message = code) { return { ok: false as const, code, message }; }

export async function validateLiveLaunchCatalog(stripe: Pick<Stripe, "prices">) {
  for (const product of Object.keys(LIVE_LAUNCH_CATALOG) as LaunchProduct[]) {
    const mapping = LIVE_LAUNCH_CATALOG[product];
    const price = await stripe.prices.retrieve(mapping.priceId);
    if (!price.livemode || !price.active || ref(price.product) !== mapping.productId || price.currency !== "usd" ||
        price.unit_amount !== LAUNCH_OFFERS[product].monthlyUsd * 100 || price.type !== "recurring" ||
        price.recurring?.interval !== "month" || price.recurring.interval_count !== 1 || price.recurring.usage_type !== "licensed") return false;
  }
  return true;
}

async function createCheckout(input: {
  accountId: string; origin: string; product: "verify" | "api" | "intelligence" | "leads" | "credits";
  plan: string; amountCents: number; credits: number; name: string; returnTo?: string;
}, client?: Stripe) {
  const status = billingStatus();
  if (!status.configured) return fail(status.blocked ?? "stripe_unconfigured", status.notice);
  if (status.mode === "live" && !input.plan.startsWith("launch")) return fail("live_checkout_disabled", LIVE_BLOCKED_NOTICE);
  if (status.mode === "unset") return fail("stripe_unconfigured");
  if (status.mode === "live" && !webhookSecretForMode("live")) return fail("webhook_unconfigured");
  if (!await getStore().getAccount(input.accountId)) return fail("account_missing");
  const stripe = client ?? await stripeClient();
  const mode = status.mode;
  let customerId = await getBillingCustomer(input.accountId, mode);
  if (!customerId) {
    const customer = await stripe.customers.create({ metadata: { noro_account_id: input.accountId } }, { idempotencyKey: `noro-customer:${mode}:${input.accountId}` });
    customerId = customer.id;
    await bindBillingCustomer(input.accountId, mode, customerId);
  }
  const customer = await stripe.customers.retrieve(customerId);
  if (customer.deleted || customer.livemode !== (mode === "live") || customer.metadata.noro_account_id !== input.accountId) return fail("customer_binding_invalid");
  let priceId: string | undefined;
  let productId: string | undefined;
  if (mode === "live" && input.product !== "credits") {
    // Validate all four mappings before creating any live checkout.
    if (!await validateLiveLaunchCatalog(stripe)) return fail("price_mapping_invalid");
    ({ priceId, productId } = LIVE_LAUNCH_CATALOG[input.product]);
  } else if (input.product === "verify") {
    priceId = verifyPriceIdForMode(mode) ?? undefined;
    productId = verifyProductIdForMode(mode) ?? undefined;
    if (mode === "test" && priceId === LIVE_VERIFY_PRICE_ID) return fail("live_price_in_test");
    if (!priceId) return fail("verify_price_unconfigured");
    const price = await stripe.prices.retrieve(priceId);
    if (price.livemode !== (mode === "live") || !price.active || ref(price.product) !== productId ||
        price.currency !== "usd" || price.unit_amount !== input.amountCents ||
        price.recurring?.interval !== "month" || price.recurring.interval_count !== 1) return fail("price_mapping_invalid");
  }
  const trial = input.plan === "launch_trial";
  const launch = trial || input.plan === "launch_paid";
  const contractInput = { accountId: input.accountId, mode, product: input.product,
    plan: input.plan, amountCents: input.amountCents, credits: input.credits, priceId, productId,
    checkoutReturnTo: launch ? productReturnPath(input.product as LaunchProduct, input.returnTo) : undefined };
  let contract = await createBillingContract(contractInput, launch);
  // Stripe may prune idempotency keys after 24h. An old uncertain, unbound request
  // must be reconciled, never replayed as an accidentally second subscription.
  if (!contract.sessionId && contract.createdAt < Date.now() - 23 * 60 * 60 * 1000) return fail("checkout_reconciliation_required");
  if (contract.sessionId && launch) {
    const previous = await checkedSession(stripe, contract);
    if (previous.mode !== "subscription" || previous.payment_method_collection !== "always") return fail("trial_card_required");
    if (previous.status === "open" && previous.url) {
      if (ref(previous.customer) !== customerId) return fail("customer_binding_invalid");
      return { ok: true as const, url: previous.url, sessionId: previous.id, id: previous.id, mode, product: input.name, amountUsd: input.amountCents / 100, priceId: contract.priceId!, resumed: true };
    }
    if (previous.status === "complete") {
      const result = await reconcileStripeEvent({ id: `confirm:${previous.id}`, type: "checkout.session.completed", created: Math.floor(Date.now()/1000), livemode: previous.livemode, data: { object: previous } } as unknown as Stripe.Event, stripe, input.accountId);
      if (!result.ok || !await activeLaunchContract(input.accountId, input.product)) return fail("subscription_confirmation_pending");
      return { ok: true as const, url: `${publicSiteOrigin(input.origin)}${productReturnPath(input.product as LaunchProduct, input.returnTo)}`, mode, alreadyEntitled: true };
    }
    if (previous.status !== "expired" || previous.subscription || ref(previous.customer) !== customerId) return fail("checkout_recovery_unavailable");
    await retireExpiredCheckout(contract.id, input.accountId, previous.id);
    contract = await createBillingContract(contractInput, true);
  }
  const metadata = { noro_contract_id: contract.id, noro_account_id: input.accountId, noro_product: input.product };
  const origin = publicSiteOrigin(input.origin);
  const returnQuery = launch ? `&product=${input.product}&returnTo=${encodeURIComponent(contract.checkoutReturnTo ?? LAUNCH_OFFERS[input.product as LaunchProduct].href)}` : "";
  const landing = "/data/billing";
  const subscription = input.product !== "credits";
  const session = await stripe.checkout.sessions.create({
    mode: subscription ? "subscription" : "payment",
    payment_method_types: ["card"],
    customer: customerId,
    client_reference_id: input.accountId,
    metadata,
    ...(subscription ? {
      payment_method_collection: "always",
      subscription_data: { metadata, ...(trial ? {
        trial_period_days: 2,
        trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } },
      } : {}) },
      custom_text: { submit: { message: trial ? `$0 today. 2-day free trial, then $${input.amountCents / 100} every month automatically unless you cancel before the trial ends. Manage or cancel in NORO Billing.` : `$${input.amountCents / 100} every month.` } },
    } : { payment_intent_data: { metadata } }),
    success_url: `${origin}${landing}?billing=success&session_id={CHECKOUT_SESSION_ID}${returnQuery}`,
    cancel_url: `${origin}${landing}?billing=cancel${returnQuery}`,
    line_items: [{ quantity: 1, ...(priceId ? { price: priceId } : { price_data: {
      currency: "usd", unit_amount: input.amountCents,
      ...(subscription ? { recurring: { interval: "month" as const } } : {}),
      product_data: { name: `${input.name} (TEST)` },
    } }) }],
    expand: ["line_items.data.price"],
  }, { idempotencyKey: `noro-checkout:${contract.id}` });
  const line = session.line_items?.data[0];
  if (!session.url || !line?.price || session.livemode !== (mode === "live")) throw new Error("checkout_mapping_missing");
  await bindCheckout(contract.id, session.id, line.price.id, ref(line.price.product));
  return { ok: true as const, url: session.url, sessionId: session.id, id: session.id, mode, product: input.name, amountUsd: input.amountCents / 100, priceId: line.price.id, ...(trial ? { trial_period_days: 2, payment_method_collection: "always" as const } : {}) };
}

export async function createLaunchCheckout(opts: { accountId: string; origin: string; product: LaunchProduct; returnTo?: string }, client?: Stripe) {
  if (await activeLaunchContract(opts.accountId, opts.product)) return { ok: true as const, url: `${publicSiteOrigin(opts.origin)}${productReturnPath(opts.product, opts.returnTo)}`, alreadyEntitled: true };
  const contracts = await launchContracts(opts.accountId);
  const trialUsed = Boolean(contracts.some((row) => row.product === opts.product && (row.trialStartedAt || row.settled.length)));
  const plan = trialUsed ? "launch_paid" : "launch_trial";
  const offer = LAUNCH_OFFERS[opts.product];
  return createCheckout({ ...opts, plan, amountCents: offer.monthlyUsd * 100, credits: 0, name: offer.name }, client);
}

export async function createVerifyCheckout(opts: { accountId: string; origin: string }) {
  // Refuse mixed catalogs before network or account access.
  if (stripeMode() === "test" && verifyPriceIdForMode("test") === LIVE_VERIFY_PRICE_ID) return fail("live_price_in_test");
  return createCheckout({ ...opts, product: "verify", plan: "launch_trial", amountCents: VERIFY_MONTHLY_USD * 100, credits: 0, name: VERIFY_PRODUCT_NAME });
}
export async function createCreditCheckout(opts: { accountId: string; packId: string; origin: string }) {
  const pack = CREDIT_PACKS.find((p) => p.id === opts.packId);
  if (!pack) return fail("unknown_pack");
  return createCheckout({ ...opts, product: "credits", plan: pack.id, amountCents: pack.priceUsd * 100, credits: pack.credits, name: `NORO Data ${pack.credits} credits` });
}
export async function createIntelligenceCheckout(opts: { accountId: string; planId: string; origin: string }) {
  const plan = intelligencePlanById(opts.planId);
  if (plan.id !== opts.planId || plan.id === "trial") return fail("invalid_paid_plan");
  if (plan.id === "enterprise" || plan.monthlyUsd == null) return fail("enterprise_not_self_serve");
  return createCheckout({ ...opts, product: "intelligence", plan: plan.id, amountCents: plan.monthlyUsd * 100, credits: 0, name: `NORO Intelligence ${plan.name}` });
}

const HANDLED = new Set(["checkout.session.completed", "payment_intent.succeeded", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed"]);
type InvoiceCompat = Stripe.Invoice & { subscription?: string | Stripe.Subscription | null };
function invoiceSubscription(invoice: InvoiceCompat) {
  return ref(invoice.parent?.subscription_details?.subscription) || ref(invoice.subscription);
}

async function checkedSession(stripe: Stripe, contract: BillingContract) {
  if (!contract.sessionId) throw new Error("billing_checkout_not_bound");
  const session = await stripe.checkout.sessions.retrieve(contract.sessionId, { expand: ["line_items.data.price"] });
  const boundCustomer = await getBillingCustomer(contract.accountId, contract.mode);
  const lines = session.line_items?.data ?? [];
  const price = lines[0]?.price;
  if (!boundCustomer || ref(session.customer) !== boundCustomer || session.livemode !== (contract.mode === "live") || session.client_reference_id !== contract.accountId ||
      session.metadata?.noro_contract_id !== contract.id || session.metadata?.noro_account_id !== contract.accountId ||
      session.metadata?.noro_product !== contract.product || lines.length !== 1 || lines[0].quantity !== 1 ||
      !price || price.id !== contract.priceId || ref(price.product) !== contract.productId ||
      price.unit_amount !== contract.amountCents || price.currency !== "usd" ||
      (contract.product !== "credits" && (price.recurring?.interval !== "month" || price.recurring.interval_count !== 1))) {
    throw new Error("billing_checkout_binding_invalid");
  }
  return session;
}

/** Always reconcile against Stripe, never trust client or event metadata as a grant. */
export async function reconcileStripeEvent(event: Stripe.Event, stripe: Stripe, expectedAccountId?: string) {
  if (!HANDLED.has(event.type)) return { ok: true as const, ignored: event.type };
  const mode = stripeMode();
  if (mode === "unset" || event.livemode !== (mode === "live")) return fail("stripe_mode_mismatch");
  const object = event.data.object as { id: string; metadata?: Record<string, string> | null };
  let contractId = object.metadata?.noro_contract_id;
  let subscription: Stripe.Subscription | undefined;
  let invoice: Stripe.Invoice | undefined;
  if (event.type.startsWith("customer.subscription.")) {
    subscription = await stripe.subscriptions.retrieve(object.id);
    contractId = subscription.metadata.noro_contract_id;
  } else if (event.type.startsWith("invoice.")) {
    invoice = await stripe.invoices.retrieve(object.id);
    const subscriptionId = invoiceSubscription(invoice);
    if (!subscriptionId) return { ok: true as const, ignored: "non_subscription_invoice" };
    subscription = await stripe.subscriptions.retrieve(subscriptionId);
    contractId = subscription.metadata.noro_contract_id;
  } else if (event.type === "checkout.session.completed") {
    const session = await stripe.checkout.sessions.retrieve(object.id);
    contractId = session.metadata?.noro_contract_id;
  } else {
    const payment = await stripe.paymentIntents.retrieve(object.id);
    contractId = payment.metadata.noro_contract_id;
  }
  // Old/unrelated Stripe objects cannot self-assign entitlements from metadata.
  if (!contractId) return { ok: true as const, ignored: "unbound_legacy_or_other_product" };
  const contract = await getBillingContract(contractId);
  if (!contract) throw new Error("billing_contract_missing");
  if (contract.mode !== mode || (expectedAccountId && expectedAccountId !== contract.accountId)) return fail("account_mismatch");
  const session = await checkedSession(stripe, contract);
  if (event.type === "checkout.session.completed" && object.id !== session.id) return fail("checkout_mismatch");
  if (session.status !== "complete") return { ok: true as const, ignored: "checkout_not_complete" };
  const observation: BillingObservation = {
    eventId: event.id, eventType: event.type, created: event.created, mode: mode as BillingMode,
    contractId, accountId: contract.accountId, sessionId: session.id, customerId: ref(session.customer), status: "active",
  };
  if (contract.product === "credits") {
    if (event.type !== "checkout.session.completed" && event.type !== "payment_intent.succeeded") return fail("product_event_mismatch");
    const paymentId = ref(session.payment_intent);
    if (!paymentId || (event.type === "payment_intent.succeeded" && object.id !== paymentId)) return fail("payment_mismatch");
    const payment = await stripe.paymentIntents.retrieve(paymentId);
    if (payment.status !== "succeeded" || session.payment_status !== "paid") return { ok: true as const, ignored: "not_paid" };
    if (payment.livemode !== event.livemode || payment.metadata.noro_contract_id !== contractId ||
        payment.metadata.noro_account_id !== contract.accountId || ref(payment.customer) !== observation.customerId ||
        payment.currency !== "usd" || payment.amount_received !== contract.amountCents || session.amount_total !== contract.amountCents) return fail("payment_mapping_invalid");
    observation.paymentId = payment.id;
    observation.amountCents = payment.amount_received;
  } else {
    if (event.type === "payment_intent.succeeded") return { ok: true as const, ignored: "subscription_requires_invoice" };
    const subscriptionId = ref(session.subscription);
    if (!subscriptionId) throw new Error("billing_subscription_missing");
    subscription ??= await stripe.subscriptions.retrieve(subscriptionId);
    if (subscription.id !== subscriptionId || subscription.livemode !== event.livemode ||
        ref(subscription.customer) !== observation.customerId || subscription.metadata.noro_account_id !== contract.accountId ||
        subscription.metadata.noro_contract_id !== contractId) return fail("subscription_binding_invalid");
    const items = subscription.items.data;
    if (items.length !== 1 || items[0].quantity !== 1 || items[0].price.id !== contract.priceId ||
        ref(items[0].price.product) !== contract.productId) return fail("subscription_price_invalid");
    observation.subscriptionId = subscriptionId;
    observation.status = event.type === "customer.subscription.deleted" ? "canceled" : subscription.status;
    observation.cancelAtPeriodEnd = subscription.cancel_at_period_end;
    if (observation.status === "trialing" && contract.plan === "launch_trial") {
      const pmId = ref(subscription.default_payment_method);
      if (!pmId || session.payment_method_collection !== "always" || session.mode !== "subscription" ||
          !subscription.trial_start || !subscription.trial_end || Math.abs(subscription.trial_end - subscription.trial_start - 172800) > 60 ||
          session.amount_total !== 0 || !["no_payment_required", "paid"].includes(session.payment_status)) return fail("trial_card_required");
      const pm = await stripe.paymentMethods.retrieve(pmId);
      if (pm.type !== "card" || pm.livemode !== event.livemode || ref(pm.customer) !== observation.customerId) return fail("trial_card_binding_invalid");
      observation.trialVerified = true;
      observation.trialStart = subscription.trial_start;
      observation.trialEnd = subscription.trial_end;
      return applyBillingObservation(observation);
    }
    // Updates/deletion do not grant. Checkout and invoice.paid reconcile the same invoice period.
    if (event.type === "checkout.session.completed" || event.type === "invoice.paid") {
      const invoiceId = invoice?.id || ref(subscription.latest_invoice);
      if (!invoiceId) throw new Error("billing_invoice_missing");
      invoice ??= await stripe.invoices.retrieve(invoiceId);
      if (invoice.status === "paid" && observation.status === "active") {
        const lines = invoice.lines.data;
        const line = lines[0];
        const price = line?.pricing?.price_details;
        const legacyLine = line as typeof line & { price?: Stripe.Price; proration?: boolean };
        if (invoiceSubscription(invoice) !== subscriptionId || ref(invoice.customer) !== observation.customerId || invoice.livemode !== event.livemode ||
            invoice.currency !== "usd" || invoice.amount_paid !== contract.amountCents || lines.length !== 1 || line.quantity !== 1 ||
            (ref(price?.price) || legacyLine.price?.id) !== contract.priceId ||
            (ref(price?.product) || ref(legacyLine.price?.product)) !== contract.productId ||
            line.parent?.subscription_item_details?.proration || legacyLine.proration ||
            !["subscription_create", "subscription_cycle"].includes(invoice.billing_reason ?? "")) return fail("invoice_mapping_invalid");
        if (line.period.start !== items[0].current_period_start || line.period.end !== items[0].current_period_end) return { ok: true as const, ignored: "old_invoice_period" };
        observation.paymentId = invoice.id;
        observation.amountCents = invoice.amount_paid;
        observation.periodStart = line.period.start;
        observation.periodEnd = line.period.end;
      }
    }
  }
  return applyBillingObservation(observation);
}

export async function confirmCheckoutSession(sessionId: string, expectedAccountId?: string) {
  if (!expectedAccountId) return fail("no_session");
  if (!sessionId.startsWith("cs_")) return fail("invalid_session");
  const stripe = await stripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  // Confirmation shares the same semantic invoice/payment dedupe as webhook delivery.
  const result = await reconcileStripeEvent({ id: `confirm:${session.id}`, type: "checkout.session.completed", created: Math.floor(Date.now() / 1000), livemode: session.livemode, data: { object: session } } as unknown as Stripe.Event, stripe, expectedAccountId);
  // A valid but still-open/unbound Checkout is not a confirmed subscription.
  if (result.ok && 'ignored' in result) return fail("subscription_confirmation_pending");
  return result;
}

export async function handleStripeWebhook(rawBody: string, signature: string | null, client?: Stripe) {
  if (stripeMode() === "unset") return fail("stripe_unconfigured");
  const secret = webhookSecretForMode();
  if (!secret) return fail("webhook_unconfigured");
  if (!signature) return fail("invalid_signature");
  const stripe = client ?? await stripeClient();
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(rawBody, signature, secret); }
  catch { return fail("invalid_signature"); }
  if (event.livemode !== (stripeMode() === "live")) return fail("stripe_mode_mismatch");
  return reconcileStripeEvent(event, stripe);
}

export async function createBillingPortal(accountId: string) {
  const mode = stripeMode();
  if (mode === "unset") return fail("stripe_unconfigured");
  const customer = await getBillingCustomer(accountId, mode);
  if (!customer) return fail("billing_customer_missing");
  const stripe = await stripeClient();
  const bound = await stripe.customers.retrieve(customer);
  if (bound.deleted || bound.livemode !== (mode === "live") || bound.metadata.noro_account_id !== accountId) return fail("customer_binding_invalid");
  const configuration = process.env.STRIPE_BILLING_PORTAL_CONFIGURATION_ID;
  if (!configuration) return fail("billing_portal_unconfigured");
  const portal = await stripe.billingPortal.sessions.create({ customer, configuration, return_url: `${publicSiteOrigin()}/data/billing?billing=managed` });
  return { ok: true as const, url: portal.url };
}

export async function launchBillingSnapshot(accountId: string) {
  const contracts = await launchContracts(accountId);
  const { launchUsage } = await import("./launch-quota");
  return Object.fromEntries(await Promise.all((Object.keys(LAUNCH_OFFERS) as LaunchProduct[]).map(async product => {
    const c = contracts.filter(c => c.product === product && c.subscriptionId).sort((a,b) => b.createdAt - a.createdAt)[0];
    const usage = await launchUsage(getStore(), accountId, product);
    return [product, { ...usage, status: !c ? "NOT_STARTED" : c.terminal || c.cancelAtPeriodEnd ? "CANCELED" : c.status === "trialing" ? "TRIAL" : c.status === "active" && usage.limit > 0 ? "ACTIVE" : "PAST_DUE", trialEnds: c?.trialEnd ? new Date(c.trialEnd * 1000).toISOString() : null, nextCharge: c && !c.terminal && !c.cancelAtPeriodEnd && ["trialing", "active"].includes(c.status) ? new Date((c.status === "trialing" ? c.trialEnd! : c.periodEnd) * 1000).toISOString() : null, price: LAUNCH_OFFERS[product].monthlyUsd, canManage: Boolean(c?.customerId && !c.terminal), trialUsed: Boolean(contracts.some(row => row.product === product && (row.trialStartedAt || row.settled.length))) }];
  })));
}
