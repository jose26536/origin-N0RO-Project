import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { getStore, shouldUsePrismaStore } from "./store";
import { reduceBilling, type BillingContract, type BillingObservation } from "./billing-state";

type ContractRow = { id: string; accountId: string; mode: string; product: string; details: string };
const memory = new Map<string, BillingContract>();
const receipts = new Set<string>();
const customers = new Map<string, string>();
let queue = Promise.resolve();
async function serial<T>(fn: () => Promise<T>): Promise<T> {
  const before = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => { release = resolve; });
  await before;
  try { return await fn(); } finally { release(); }
}
async function database(): Promise<PrismaClient> { return (await import("../db")).prisma; }
async function accountLock(tx: Prisma.TransactionClient, accountId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "NoroDataAccount" WHERE "id" = ${accountId} FOR UPDATE`;
  if (!rows.length) throw new Error("billing_account_missing");
}
async function read(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<ContractRow[]>`SELECT * FROM "NoroDataBillingContract" WHERE "id" = ${id}`;
  return rows[0] ? JSON.parse(rows[0].details) as BillingContract : undefined;
}
async function write(tx: Prisma.TransactionClient, contract: BillingContract) {
  await tx.$executeRaw`UPDATE "NoroDataBillingContract" SET "details" = ${JSON.stringify(contract)} WHERE "id" = ${contract.id}`;
}

export async function getBillingCustomer(accountId: string, mode: string) {
  const id = `${mode}:${accountId}`;
  if (!shouldUsePrismaStore()) return customers.get(id);
  const rows = await (await database()).$queryRaw<Array<{ customerId: string }>>`SELECT "customerId" FROM "NoroDataBillingCustomer" WHERE "id" = ${id}`;
  return rows[0]?.customerId;
}

export async function bindBillingCustomer(accountId: string, mode: string, customerId: string) {
  const id = `${mode}:${accountId}`;
  if (!shouldUsePrismaStore()) {
    if (customers.has(id) && customers.get(id) !== customerId) throw new Error("billing_customer_mismatch");
    customers.set(id, customerId); return;
  }
  await (await database()).$transaction(async (tx) => {
    await accountLock(tx, accountId);
    await tx.$executeRaw`INSERT INTO "NoroDataBillingCustomer" ("id", "accountId", "mode", "customerId") VALUES (${id}, ${accountId}, ${mode}, ${customerId}) ON CONFLICT ("id") DO NOTHING`;
    const rows = await tx.$queryRaw<Array<{ customerId: string }>>`SELECT "customerId" FROM "NoroDataBillingCustomer" WHERE "id" = ${id}`;
    if (rows[0]?.customerId !== customerId) throw new Error("billing_customer_mismatch");
  });
}

export async function getBillingContract(id: string) {
  if (!shouldUsePrismaStore()) return memory.get(id) ? structuredClone(memory.get(id)!) : undefined;
  return read(await database(), id);
}

export async function createBillingContract(input: Pick<BillingContract, "accountId" | "mode" | "product" | "plan" | "amountCents" | "credits" | "priceId" | "productId" | "checkoutReturnTo">, reusePending = false) {
  const contract: BillingContract = { ...input, id: `bc_${randomUUID()}`, createdAt: Date.now(), lastEventCreated: 0, periodStart: 0, periodEnd: 0, terminal: false, suspended: false, status: "opening", settled: [] };
  const check = (others: BillingContract[]) => {
    if (input.plan === "launch_trial" && others.some(c => c.trialStartedAt || c.settled.length)) throw new Error("trial_already_used");
    if (reusePending && input.product !== "credits") {
      if (others.some(c => !c.terminal && c.subscriptionId)) throw new Error("billing_subscription_exists");
      const pending = others.filter(c => !c.terminal && !c.subscriptionId).sort((a,b) => b.createdAt - a.createdAt)[0];
      if (pending) {
        if (pending.plan !== input.plan || pending.amountCents !== input.amountCents ||
            (input.priceId && pending.priceId && pending.priceId !== input.priceId) ||
            (input.productId && pending.productId && pending.productId !== input.productId)) throw new Error("billing_binding_mismatch");
        return pending;
      }
    }
    if (input.product !== "credits" && others.some((c) => !c.terminal &&
        (c.subscriptionId || c.createdAt > Date.now() - 86_400_000))) throw new Error("billing_subscription_exists");
  };
  if (!shouldUsePrismaStore()) return serial(async () => {
    if (!await getStore().getAccount(input.accountId)) throw new Error("billing_account_missing");
    const pending = check([...memory.values()].filter((c) => c.accountId === input.accountId && c.mode === input.mode && c.product === input.product));
    if (pending) return structuredClone(pending);
    memory.set(contract.id, structuredClone(contract));
    return contract;
  });
  return (await database()).$transaction(async (tx) => {
    await accountLock(tx, input.accountId);
    const rows = await tx.$queryRaw<ContractRow[]>`SELECT * FROM "NoroDataBillingContract" WHERE "accountId" = ${input.accountId} AND "mode" = ${input.mode} AND "product" = ${input.product}`;
    const pending = check(rows.map((r) => JSON.parse(r.details)));
    if (pending) return pending;
    await tx.$executeRaw`INSERT INTO "NoroDataBillingContract" ("id", "accountId", "mode", "product", "details") VALUES (${contract.id}, ${contract.accountId}, ${contract.mode}, ${contract.product}, ${JSON.stringify(contract)})`;
    return contract;
  });
}

/** Only a provider-confirmed expired, unactivated Checkout may be retired. */
export async function retireExpiredCheckout(id: string, accountId: string, sessionId: string) {
  const retire = (c: BillingContract | undefined) => {
    if (!c || c.accountId !== accountId || c.sessionId !== sessionId || c.subscriptionId || c.trialStartedAt || c.settled.length) throw new Error("billing_binding_mismatch");
    c.terminal = true; c.status = "checkout_expired";
  };
  if (!shouldUsePrismaStore()) return serial(async () => { retire(memory.get(id)); });
  await (await database()).$transaction(async tx => {
    await accountLock(tx, accountId);
    const c = await read(tx, id); retire(c); await write(tx, c!);
  });
}

export async function bindCheckout(id: string, sessionId: string, priceId: string, productId: string) {
  const current = await getBillingContract(id);
  if (!current) throw new Error("billing_contract_missing");
  const bind = (c: BillingContract) => {
    if (c.sessionId && c.sessionId !== sessionId) throw new Error("billing_binding_mismatch");
    Object.assign(c, { sessionId, priceId, productId, status: "checkout" });
  };
  if (!shouldUsePrismaStore()) return serial(async () => { bind(memory.get(id)!); });
  await (await database()).$transaction(async (tx) => {
    await accountLock(tx, current.accountId);
    const c = (await read(tx, id))!;
    bind(c);
    await write(tx, c);
  });
}

export async function applyBillingObservation(event: BillingObservation) {
  const receiptId = `${event.mode}:${event.eventId}`;
  const duplicate = { ok: true as const, granted: false, duplicate: true, credits: 0, outcome: "event_duplicate" };
  if (!shouldUsePrismaStore()) return serial(async () => {
    if (receipts.has(receiptId)) return duplicate;
    const c = structuredClone(memory.get(event.contractId));
    if (!c) throw new Error("billing_contract_missing");
    const effect = reduceBilling(c, event);
    const store = getStore();
    const account = await store.getAccount(c.accountId);
    if (!account) throw new Error("billing_account_missing");
    if (effect.verify) await store.setVerifyEntitlement(c.accountId, {
      paid: effect.verify.paid, checksRemaining: effect.verify.reset ?? account.verifyChecksRemaining,
      periodEnd: effect.verify.periodEnd === undefined ? account.verifyPeriodEnd : effect.verify.periodEnd ? new Date(effect.verify.periodEnd * 1000).toISOString() : null,
    });
    if (effect.intelligencePlan) await store.setIntelligencePlan(c.accountId, effect.intelligencePlan as "trial" | "pro" | "business");
    if (effect.granted) await store.grantPayment({ accountId: c.accountId, packId: c.plan, credits: effect.credits, amountCents: effect.amountCents, stripeEventId: receiptId, mode: c.mode });
    memory.set(c.id, c);
    receipts.add(receiptId);
    return { ok: true as const, ...effect, duplicate: /duplicate|replay|stale|old_period/.test(effect.outcome) };
  });
  const db = await database();
  return db.$transaction(async (tx) => {
    // Shared account lock serializes receipts, quota grants and concurrent checkout events.
    await accountLock(tx, event.accountId);
    const c = await read(tx, event.contractId);
    if (!c) throw new Error("billing_contract_missing");
    // Binding is checked even for duplicate deliveries.
    if (c.accountId !== event.accountId || c.mode !== event.mode) throw new Error("billing_binding_mismatch");
    const existing = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "NoroDataBillingReceipt" WHERE "id" = ${receiptId}`;
    if (existing.length) return duplicate;
    const effect = reduceBilling(c, event);
    const data: Prisma.NoroDataAccountUpdateInput = {};
    if (effect.verify) {
      data.verifyPaid = effect.verify.paid;
      if (effect.verify.reset !== undefined) data.verifyChecksRemaining = effect.verify.reset;
      if (effect.verify.periodEnd !== undefined) data.verifyPeriodEnd = effect.verify.periodEnd ? new Date(effect.verify.periodEnd * 1000) : null;
    }
    if (effect.intelligencePlan) data.intelligencePlan = effect.intelligencePlan;
    if (effect.granted) {
      data.creditBalance = { increment: effect.credits };
      data.paidCentsLifetime = { increment: effect.amountCents };
      await tx.noroDataPayment.create({ data: { id: randomUUID(), accountId: c.accountId, packId: c.plan, credits: effect.credits, amountCents: effect.amountCents, stripeEventId: receiptId, mode: c.mode } });
      await tx.noroDataLedger.create({ data: { id: randomUUID(), accountId: c.accountId, delta: effect.credits, reason: `stripe_${c.mode}_${c.plan}`, requestId: event.eventId } });
    }
    if (Object.keys(data).length) await tx.noroDataAccount.update({ where: { id: c.accountId }, data });
    await write(tx, c);
    await tx.$executeRaw`INSERT INTO "NoroDataBillingReceipt" ("id", "contractId", "outcome") VALUES (${receiptId}, ${c.id}, ${effect.outcome})`;
    await tx.noroDataWebhookEvent.upsert({ where: { stripeEventId: event.eventId }, create: { id: randomUUID(), stripeEventId: event.eventId, type: event.eventType, livemode: event.mode === "live", outcome: effect.outcome }, update: {} });
    return { ok: true as const, ...effect, duplicate: /duplicate|replay|stale|old_period/.test(effect.outcome) };
  }, { timeout: 15000 });
}

export function resetBillingMemory() { memory.clear(); receipts.clear(); customers.clear(); }

/**
 * Contracts are read in the mode Stripe is running in (same rule as stripeMode() in billing.ts,
 * kept local to avoid an import cycle). A production site on test keys must see its test-mode
 * trials; live keys still only ever see live contracts.
 */
export function contractMode(env: NodeJS.ProcessEnv = process.env): "test" | "live" {
  if (env.NODE_TEST_CONTEXT) return "test";
  const key = env.STRIPE_SECRET_KEY?.trim() ?? "";
  return key.startsWith("sk_test_") || key.startsWith("rk_test_") ? "test" : "live";
}

export async function launchContracts(accountId: string) {
  const mode = contractMode();
  return !shouldUsePrismaStore()
    ? [...memory.values()].filter(c => c.accountId === accountId && c.mode === mode).map(c => structuredClone(c))
    : (await (await database()).noroDataBillingContract.findMany({ where: { accountId, mode } })).map(r => JSON.parse(r.details) as BillingContract);
}
/** Access requires a Stripe-verified card trial or a paid, current product period. */
export async function activeLaunchContract(accountId: string, product: string) {
  return (await launchContracts(accountId)).find(c => c.product === product && c.plan.startsWith("launch") && !c.terminal && !c.suspended && (
    c.status === "trialing" ? Boolean(!c.convertedAt && !c.settled.length && c.trialStartedAt && c.trialEnd && c.trialEnd * 1000 > Date.now()) :
    c.status === "active" && c.settled.length > 0 && c.periodEnd * 1000 > Date.now()
  ));
}
