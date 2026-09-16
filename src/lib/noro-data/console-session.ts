import { cookies } from "next/headers";
import { getStore } from "@/lib/noro-data/store";
import { v1Endpoints } from "@/lib/noro-data/catalog";
import { CREDIT_PACKS, PORTFOLIO_POLICY } from "@/lib/noro-data/policy";
import { billingStatus } from "@/lib/noro-data/billing";

export const SESSION_COOKIE = "noro_data_sid";

export async function readAccountId() {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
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
  const nearCeiling =
    account.creditBalance <= Math.max(25, PORTFOLIO_POLICY.freeTierCredits * 0.15);
  return {
    account,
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
    tickets,
    ledger,
    nearCeiling,
    capabilities: v1Endpoints(),
    packs: CREDIT_PACKS,
    policy: PORTFOLIO_POLICY,
    billing: billingStatus(),
  };
}
