export type BillingMode = "test" | "live";
export type BillingProduct = "verify" | "api" | "intelligence" | "leads" | "credits";
export type BillingContract = {
  id: string;
  accountId: string;
  mode: BillingMode;
  product: BillingProduct;
  plan: string;
  amountCents: number;
  credits: number;
  priceId?: string;
  productId?: string;
  sessionId?: string;
  checkoutReturnTo?: string;
  customerId?: string;
  subscriptionId?: string;
  createdAt: number;
  lastEventCreated: number;
  periodStart: number;
  periodEnd: number;
  terminal: boolean;
  suspended: boolean;
  status: string;
  settled: string[];
  trialStartedAt?: number;
  trialEnd?: number;
  trialCanceledAt?: number;
  convertedAt?: number;
  cancelAtPeriodEnd?: boolean;
};

export type BillingObservation = {
  eventId: string;
  eventType: string;
  created: number;
  mode: BillingMode;
  accountId: string;
  contractId: string;
  sessionId: string;
  customerId: string;
  subscriptionId?: string;
  status: string;
  trialVerified?: boolean;
  trialStart?: number;
  trialEnd?: number;
  cancelAtPeriodEnd?: boolean;
  // Set only after retrieving and checking the paid invoice / payment with Stripe.
  paymentId?: string;
  periodStart?: number;
  periodEnd?: number;
  amountCents?: number;
};

export type BillingEffect = {
  outcome: string;
  granted: boolean;
  credits: number;
  amountCents: number;
  verify?: { paid: boolean; reset?: number; periodEnd?: number };
  intelligencePlan?: string;
};

export function reduceBilling(contract: BillingContract, event: BillingObservation): BillingEffect {
  if (event.mode !== contract.mode || event.accountId !== contract.accountId || event.contractId !== contract.id ||
      event.sessionId !== contract.sessionId || !event.customerId ||
      (contract.customerId && contract.customerId !== event.customerId) ||
      (contract.subscriptionId && contract.subscriptionId !== event.subscriptionId)) {
    throw new Error("billing_binding_mismatch");
  }
  const effect: BillingEffect = { outcome: "observed", granted: false, credits: 0, amountCents: 0 };
  if (contract.terminal) return { ...effect, outcome: "terminal_replay" };
  // Terminal deletion wins even when events arrive out of order. Current Stripe state
  // is retrieved before reduction; old active events cannot resurrect a canceled sub.
  const terminal = event.status === "canceled" || event.status === "incomplete_expired";
  if (!terminal && !event.paymentId && event.created < contract.lastEventCreated) return { ...effect, outcome: "stale" };
  if (event.status === "trialing" && (contract.plan !== "launch_trial" || !event.trialVerified || !event.trialStart || !event.trialEnd || event.trialEnd <= event.trialStart || event.trialEnd * 1000 <= Date.now() || contract.settled.length || contract.convertedAt)) return { ...effect, outcome: "trial_not_verified" };
  contract.customerId = event.customerId;
  contract.subscriptionId = event.subscriptionId;
  contract.lastEventCreated = Math.max(contract.lastEventCreated, event.created);
  contract.status = event.status;
  contract.terminal = terminal;
  contract.cancelAtPeriodEnd = event.cancelAtPeriodEnd ?? contract.cancelAtPeriodEnd;
  if (contract.trialStartedAt && !contract.convertedAt && (terminal || event.cancelAtPeriodEnd)) contract.trialCanceledAt ??= event.created;
  if (event.status === "trialing") {
    if (contract.plan !== "launch_trial" || !event.trialVerified || !event.trialStart || !event.trialEnd || event.trialEnd <= event.trialStart || event.trialEnd * 1000 <= Date.now()) return { ...effect, outcome: "trial_not_verified" };
    if (contract.settled.length || contract.convertedAt) return { ...effect, outcome: "trial_reentry_refused" };
    if (contract.trialStartedAt && (contract.trialStartedAt !== event.trialStart || contract.trialEnd !== event.trialEnd)) throw new Error("trial_period_changed");
    contract.trialStartedAt ??= event.trialStart;
    contract.trialEnd = event.trialEnd;
    contract.suspended = false;
    if (event.cancelAtPeriodEnd) contract.trialCanceledAt ??= event.created;
    return { ...effect, outcome: "trial_verified" };
  }
  if (terminal || ["unpaid", "past_due", "paused", "incomplete"].includes(event.status)) {
    contract.suspended = true;
    if (contract.product === "verify") effect.verify = { paid: false, ...(terminal ? { reset: 0, periodEnd: 0 } : {}) };
    if (contract.product === "intelligence" && !contract.plan.startsWith("launch")) effect.intelligencePlan = "trial";
    return { ...effect, outcome: terminal ? "revoked" : "suspended" };
  }
  // Status notifications are not payment evidence. Only a paid invoice can renew.
  if (!event.paymentId) return effect;
  if (contract.product === "credits") {
    if (contract.settled.includes(event.paymentId)) return { ...effect, outcome: "payment_duplicate" };
    contract.settled.push(event.paymentId);
    return { ...effect, outcome: "granted", granted: true, credits: contract.credits, amountCents: event.amountCents ?? 0 };
  }
  const start = event.periodStart ?? 0;
  const end = event.periodEnd ?? 0;
  if (event.status !== "active" || !start || end <= start) throw new Error("billing_invalid_paid_period");
  if (end * 1000 <= Date.now()) return { ...effect, outcome: "expired_invoice" };
  if (start < contract.periodStart) return { ...effect, outcome: "old_period" };
  const periodKey = `${event.subscriptionId}:${start}:${end}`;
  if (contract.settled.includes(periodKey)) {
    if (contract.suspended) {
      // Recovery of an already-paid period restores access, never its consumed allowance.
      contract.suspended = false;
      if (contract.product === "verify") effect.verify = { paid: true };
      if (contract.product === "intelligence" && !contract.plan.startsWith("launch")) effect.intelligencePlan = contract.plan;
      return { ...effect, outcome: "restored_without_reset" };
    }
    return { ...effect, outcome: "period_duplicate" };
  }
  // A changed invoice for the same period must not reset the quota (e.g. proration).
  if (contract.periodStart && start <= contract.periodStart) return { ...effect, outcome: "period_duplicate" };
  if (contract.trialStartedAt) contract.convertedAt ??= event.created;
  contract.settled.push(periodKey);
  contract.periodStart = start;
  contract.periodEnd = end;
  contract.suspended = false;
  if (contract.product === "verify") effect.verify = { paid: true, reset: 50, periodEnd: end };
  if (contract.product === "intelligence" && !contract.plan.startsWith("launch")) effect.intelligencePlan = contract.plan;
  return { ...effect, outcome: "granted", granted: true, amountCents: event.amountCents ?? 0 };
}
