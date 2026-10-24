import { launchUsage } from "./launch-quota";
import { cookies } from "next/headers";
import { getStore } from "@/lib/noro-data/store";
import { publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { CREDIT_PACKS, PORTFOLIO_POLICY } from "@/lib/noro-data/policy";
import { billingStatus, launchBillingSnapshot } from "@/lib/noro-data/billing";
import { intelligencePlanById, INTELLIGENCE_PLANS, NORO_PRODUCTS } from "@/lib/noro-data/products";
import { parseDataSession, SESSION_COOKIE } from "@/lib/noro-data/account-auth";
import { aiNativeRuntimeStatus } from "@/lib/noro-data/ai/runtime-status";

export { SESSION_COOKIE };

export async function readAccountId() {
  const jar = await cookies();
  return parseDataSession(jar.get(SESSION_COOKIE)?.value ?? null);
}

export async function requireAccount() {
  const id = await readAccountId();
  if (!id) return null;
  return (await getStore().getAccount(id)) ?? null;
}

export async function consoleSnapshot(accountId: string) {
  const store = getStore();
  const account = await store.getAccount(accountId);
  if (!account) return null;
  const keys = await store.listKeys(accountId);
  const usage = await store.listUsage(accountId, 50);
  const tickets = await store.listTickets(accountId);
  const ledger = await store.listLedger(accountId, 30);
  const passwordHash = await store.getPasswordHash(accountId);
  const lists = await store.listSavedLists(accountId);
  const intelPlan = intelligencePlanById(account.intelligencePlan);
  const nearCeiling =
    account.creditBalance <= Math.max(25, PORTFOLIO_POLICY.freeTierCredits * 0.15);
  const ok = usage.filter((e) => e.status === "ok");
  const err = usage.filter((e) => e.status === "error");
  const originCount = (name: string) => ok.filter((e) => e.origin === name).length;
  const creditsUsed = ok.reduce((s, e) => s + e.credits, 0);
  const activated = ok.length > 0;
  return {
    account: {
      ...account,
      planLabel: account.paidCentsLifetime > 0 ? "Prepaid" : "Developer",
    },
    keys: keys.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      revokedAt: k.revokedAt,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      plaintextOnce: k.plaintextOnce ?? null,
    })),
    usage,
    launchUsage: Object.fromEntries(await Promise.all((["api", "intelligence", "leads"] as const).map(async (product) => [product, await launchUsage(store, accountId, product)]))),
    tickets,
    ledger,
    nearCeiling,
    hasPassword: Boolean(passwordHash),
    activated,
    stats: {
      requests: usage.length,
      errors: err.length,
      creditsUsed,
      creditsRemaining: account.creditBalance,
      origins: {
        STORE_HIT: originCount("STORE_HIT"),
        REFRESH: originCount("REFRESH"),
        DERIVED: originCount("DERIVED"),
        UPSTREAM: originCount("UPSTREAM"),
        SEARCH: originCount("SEARCH"),
      },
    },
    capabilities: publicLiveEndpoints(),
    packs: CREDIT_PACKS,
    policy: PORTFOLIO_POLICY,
    billing: billingStatus(),
    subscriptions: await launchBillingSnapshot(accountId),
    lists,
    intelligence: {
      planId: intelPlan.id,
      plan: intelPlan,
      plans: INTELLIGENCE_PLANS,
    },
    products: NORO_PRODUCTS,
    aiNative: aiNativeRuntimeStatus(),
  };
}
