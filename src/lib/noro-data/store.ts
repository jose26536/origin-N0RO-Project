import { createHash, randomBytes } from "node:crypto";
import type {
  AccountRecord,
  ApiKeyRecord,
  LedgerEntry,
  PaymentRecord,
  SupportTicket,
  MarginLedgerRow,
  SavedList,
  SavedListItem,
  NoroProductId,
  IntelligencePlanId,
  UsageEvent,
  WebhookEventRecord,
} from "./types";
import { PORTFOLIO_POLICY } from "./policy";
import { createMemoryDataLayer, type DataLayer } from "./data-layer";

export const NORO_DATA_KEY_PREFIX = "noro_";

export function id(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

export function now() {
  return new Date().toISOString();
}

export type DebitResult =
  | { ok: true; creditBalance: number }
  | { ok: false };

export type HoldRecord = {
  id: string;
  accountId: string;
  requestId: string;
  credits: number;
  status: "held" | "settled" | "refunded";
  idempotencyKey?: string;
  createdAt: string;
};

export type NoroDataStore = {
  createAccount(email: string, opts?: { external?: boolean; passwordHash?: string; rejectExisting?: boolean }): Promise<AccountRecord>;
  linkVerifiedIdentity(subject: string, email: string): Promise<{ account: AccountRecord; created: boolean }>;
  issueKey(accountId: string, name: string, scopes: string[]): Promise<ApiKeyRecord>;
  findKey(plaintext: string): Promise<ApiKeyRecord | undefined>;
  findActiveKey(accountId: string): Promise<ApiKeyRecord | undefined>;
  getAccount(id: string): Promise<AccountRecord | undefined>;
  findAccountByEmail(email: string): Promise<AccountRecord | undefined>;
  listKeys(accountId: string): Promise<ApiKeyRecord[]>;
  listUsage(accountId: string, limit?: number): Promise<UsageEvent[]>;
  quotaUsed(bucket: string): Promise<number>;
  adjustQuota(bucket: string, amount: number, limit: number): Promise<boolean>;
  listTickets(accountId: string): Promise<SupportTicket[]>;
  listLedger(accountId: string, limit?: number): Promise<LedgerEntry[]>;
  listAccounts(): Promise<AccountRecord[]>;
  listAllUsage(): Promise<UsageEvent[]>;
  listAllTickets(): Promise<SupportTicket[]>;
  listKill(): Promise<string[]>;
  listPayments(): Promise<PaymentRecord[]>;
  recordWebhookEvent(input: {
    stripeEventId: string;
    type: string;
    livemode: boolean;
    outcome: string;
  }): Promise<void>;
  listWebhookEvents(limit?: number): Promise<WebhookEventRecord[]>;
  setPasswordHash(accountId: string, hash: string): Promise<void>;
  getPasswordHash(accountId: string): Promise<string | null>;
  revokeKey(accountId: string, keyId: string): Promise<boolean>;
  rotateKey(
    accountId: string,
    keyId: string,
    name?: string,
  ): Promise<ApiKeyRecord | undefined>;
  debit(
    accountId: string,
    credits: number,
    reason: string,
    endpoint: string,
    requestId: string,
  ): Promise<DebitResult>;
  reserveCredits(input: {
    accountId: string;
    credits: number;
    requestId: string;
    endpoint: string;
    idempotencyKey?: string;
  }): Promise<{ ok: true; hold: HoldRecord; creditBalance: number } | { ok: false; code: string }>;
  settleHold(holdId: string): Promise<boolean>;
  refundHold(holdId: string): Promise<boolean>;
  getIdempotentResponse(accountId: string, key: string): Promise<Record<string, unknown> | undefined>;
  putIdempotentResponse(accountId: string, key: string, body: Record<string, unknown>): Promise<void>;
  grant(accountId: string, credits: number, reason: string): Promise<void>;
  recordUsage(event: Omit<UsageEvent, "id" | "createdAt">): Promise<void>;
  recordMargin(row: Omit<MarginLedgerRow, "id" | "createdAt">): Promise<MarginLedgerRow>;
  listMarginLedger(limit?: number): Promise<MarginLedgerRow[]>;
  touchKey(keyId: string): Promise<void>;
  openTicket(accountId: string, subject: string, body: string): Promise<SupportTicket>;
  replyTicket(ticketId: string, reply: string): Promise<SupportTicket | undefined>;
  setKill(target: string, on: boolean): Promise<void>;
  isKilled(target: string): Promise<boolean>;
  hitRateLimit(bucket: string, limit: number): Promise<boolean>;
  forceCreditBalance(accountId: string, credits: number): Promise<void>;
  setPreferredProduct(accountId: string, product: NoroProductId | null): Promise<void>;
  setIntelligencePlan(accountId: string, plan: IntelligencePlanId): Promise<void>;
  createSavedList(accountId: string, name: string, product?: NoroProductId): Promise<SavedList>;
  addSavedListItem(accountId: string, listId: string, item: Omit<SavedListItem, "id" | "listId" | "createdAt">): Promise<SavedList | undefined>;
  listSavedLists(accountId: string, product?: NoroProductId): Promise<SavedList[]>;
  flagExpansion(
    accountId: string,
    flag: AccountRecord["expansionFlag"],
  ): Promise<void>;
  grantPayment(input: {
    accountId: string;
    packId: string;
    credits: number;
    amountCents: number;
    stripeEventId: string;
    mode: string;
  }): Promise<{ granted: boolean; duplicate: boolean }>;
  setVerifyEntitlement(
    accountId: string,
    entitlement: { paid: boolean; checksRemaining: number; periodEnd: string | null },
  ): Promise<void>;
  consumeVerifyCheck(accountId: string): Promise<{ ok: true; remaining: number } | { ok: false; code: string }>;
  data: DataLayer;
};

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createMemoryStore(): NoroDataStore {
  const quotas = new Map<string, number>();
  const accounts = new Map<string, AccountRecord>();
  const keys = new Map<string, ApiKeyRecord>();
  const ledger: LedgerEntry[] = [];
  const usage: UsageEvent[] = [];
  const margins: MarginLedgerRow[] = [];
  const savedLists: SavedList[] = [];
  const tickets: SupportTicket[] = [];
  const kill = new Set<string>();
  const rate = new Map<string, { window: number; count: number }>();
  const payments = new Set<string>();
  const paymentRows: PaymentRecord[] = [];
  const webhookEvents: WebhookEventRecord[] = [];
  const passwordHashes = new Map<string, string>();
  const identityAccounts = new Map<string, string>();
  const holds = new Map<string, HoldRecord>();
  const idempotency = new Map<string, Record<string, unknown>>();
  const data = createMemoryDataLayer();

  const store: NoroDataStore = {
    async createAccount(email: string, opts?: { external?: boolean; passwordHash?: string; rejectExisting?: boolean }) {
      const normalized = email.trim().toLowerCase();
      const existing = [...accounts.values()].find(a => a.email === normalized);
      if (existing) {
        if (opts?.rejectExisting) throw new Error("account_exists");
        return existing;
      }
      const account: AccountRecord = {
        id: id("acct"),
        email: email.trim().toLowerCase(),
        plan: "sandbox",
        creditBalance: PORTFOLIO_POLICY.freeTierCredits,
        killSwitch: false,
        createdAt: now(),
        expansionFlag: null,
        preferredProduct: null,
        intelligencePlan: "trial",
        paidCentsLifetime: 0,
        external: opts?.external ?? true,
        verifyPaid: false,
        verifyChecksRemaining: 0,
        verifyPeriodEnd: null,
      };
      accounts.set(account.id, account);
      if (opts?.passwordHash) passwordHashes.set(account.id, opts.passwordHash);
      ledger.push({
        id: id("led"),
        accountId: account.id,
        delta: account.creditBalance,
        reason: "free_tier_grant",
        createdAt: now(),
      });
      return account;
    },

    async linkVerifiedIdentity(subject, email) {
      const bound = identityAccounts.get(subject);
      if (bound) {
        const account = accounts.get(bound);
        if (!account) throw new Error("identity_account_missing");
        return { account, created: false };
      }
      const normalized = email.trim().toLowerCase();
      const existing = [...accounts.values()].find(a => a.email === normalized);
      const account = existing ?? await store.createAccount(normalized, { external: true });
      identityAccounts.set(subject, account.id);
      return { account, created: !existing };
    },

    async issueKey(accountId: string, name: string, scopes: string[]) {
      const secret = `${NORO_DATA_KEY_PREFIX}${randomBytes(18).toString("hex")}`;
      const record: ApiKeyRecord = {
        id: id("key"),
        accountId,
        name,
        prefix: secret.slice(0, 16),
        hash: hashSecret(secret),
        plaintextOnce: secret,
        scopes,
        revokedAt: null,
        createdAt: now(),
        lastUsedAt: null,
      };
      keys.set(record.id, record);
      return record;
    },

    async findKey(plaintext: string) {
      const secret = typeof plaintext === "string" ? plaintext.trim() : "";
      if (!secret || !secret.startsWith(NORO_DATA_KEY_PREFIX)) return undefined;
      const hashed = hashSecret(secret);
      for (const key of keys.values()) {
        if (key.hash === hashed && !key.revokedAt) return key;
      }
      return undefined;
    },

    async findActiveKey(accountId: string) {
      for (const key of keys.values()) {
        if (key.accountId === accountId && !key.revokedAt) return key;
      }
      return undefined;
    },

    async getAccount(accountId: string) {
      return accounts.get(accountId);
    },

    async findAccountByEmail(email: string) {
      const needle = email.trim().toLowerCase();
      for (const a of accounts.values()) {
        if (a.email === needle) return a;
      }
      return undefined;
    },

    async listKeys(accountId: string) {
      return [...keys.values()].filter((k) => k.accountId === accountId);
    },

    async quotaUsed(bucket) { return quotas.get(bucket) ?? 0; },
    async adjustQuota(bucket, amount, limit) {
      const next = (quotas.get(bucket) ?? 0) + amount;
      if (!Number.isSafeInteger(amount) || next < 0 || next > limit) return false;
      quotas.set(bucket, next);
      return true;
    },
    async listUsage(accountId: string, limit = 50) {
      return usage.filter((e) => e.accountId === accountId).slice(-limit).reverse();
    },

    async listTickets(accountId: string) {
      return tickets.filter((t) => t.accountId === accountId).reverse();
    },

    async listLedger(accountId: string, limit = 30) {
      return ledger.filter((e) => e.accountId === accountId).slice(-limit).reverse();
    },

    async listAccounts() {
      return [...accounts.values()];
    },

    async listAllUsage() {
      return [...usage];
    },

    async listAllTickets() {
      return [...tickets];
    },

    async listKill() {
      return [...kill];
    },

    async listPayments() {
      return [...paymentRows].reverse();
    },

    async recordWebhookEvent(input) {
      webhookEvents.push({
        id: id("wh"),
        stripeEventId: input.stripeEventId,
        type: input.type,
        livemode: input.livemode,
        outcome: input.outcome,
        createdAt: now(),
      });
    },

    async listWebhookEvents(limit = 50) {
      return webhookEvents.slice(-limit).reverse();
    },

    async setPasswordHash(accountId, hash) {
      passwordHashes.set(accountId, hash);
    },

    async getPasswordHash(accountId) {
      return passwordHashes.get(accountId) ?? null;
    },

    async revokeKey(accountId: string, keyId: string) {
      const key = keys.get(keyId);
      if (!key || key.accountId !== accountId) return false;
      key.revokedAt = now();
      key.plaintextOnce = undefined;
      return true;
    },

    async rotateKey(accountId: string, keyId: string, name?: string) {
      const previous = keys.get(keyId);
      if (!previous || previous.accountId !== accountId) return undefined;
      await store.revokeKey(accountId, keyId);
      return store.issueKey(accountId, name ?? previous.name, previous.scopes);
    },

    async debit(accountId, credits, reason, endpoint, requestId) {
      const account = accounts.get(accountId);
      if (!account) return { ok: false };
      if (account.creditBalance < credits) return { ok: false };
      account.creditBalance -= credits;
      ledger.push({
        id: id("led"),
        accountId,
        delta: -credits,
        reason,
        endpoint,
        requestId,
        createdAt: now(),
      });
      return { ok: true, creditBalance: account.creditBalance };
    },

    async reserveCredits(input) {
      if (input.idempotencyKey) {
        const existing = [...holds.values()].find(
          (h) => h.accountId === input.accountId && h.idempotencyKey === input.idempotencyKey && h.status !== "refunded",
        );
        if (existing) {
          const account = accounts.get(input.accountId);
          return { ok: true, hold: existing, creditBalance: account?.creditBalance ?? 0 };
        }
      }
      const debited = await store.debit(
        input.accountId,
        input.credits,
        "reserve",
        input.endpoint,
        input.requestId,
      );
      if (!debited.ok) return { ok: false, code: "insufficient_credits" };
      const hold: HoldRecord = {
        id: id("hold"),
        accountId: input.accountId,
        requestId: input.requestId,
        credits: input.credits,
        status: "held",
        idempotencyKey: input.idempotencyKey,
        createdAt: now(),
      };
      holds.set(hold.id, hold);
      return { ok: true, hold, creditBalance: debited.creditBalance };
    },

    async settleHold(holdId) {
      const hold = holds.get(holdId);
      if (!hold || hold.status !== "held") return false;
      hold.status = "settled";
      return true;
    },

    async refundHold(holdId) {
      const hold = holds.get(holdId);
      if (!hold || hold.status !== "held") return false;
      await store.grant(hold.accountId, hold.credits, "reserve_refund");
      hold.status = "refunded";
      return true;
    },

    async getIdempotentResponse(accountId, key) {
      return idempotency.get(`${accountId}:${key}`);
    },

    async putIdempotentResponse(accountId, key, body) {
      idempotency.set(`${accountId}:${key}`, body);
    },

    async grant(accountId, credits, reason) {
      const account = accounts.get(accountId);
      if (!account) return;
      account.creditBalance += credits;
      ledger.push({
        id: id("led"),
        accountId,
        delta: credits,
        reason,
        createdAt: now(),
      });
    },

    async recordUsage(event) {
      usage.push({ ...event, id: id("use"), createdAt: now() });
    },

    async recordMargin(row) {
      const ts = now();
      const saved: MarginLedgerRow = {
        ...row,
        id: id("mgn"),
        timestamp: row.timestamp ?? ts,
        createdAt: ts,
      };
      margins.push(saved);
      return saved;
    },

    async listMarginLedger(limit = 100) {
      return margins.slice(-limit).reverse();
    },

    async touchKey(keyId) {
      const key = keys.get(keyId);
      if (key) key.lastUsedAt = now();
    },

    async openTicket(accountId, subject, body) {
      const ticket: SupportTicket = {
        id: id("tkt"),
        accountId,
        subject,
        body,
        status: "open",
        createdAt: now(),
        firstResponseAt: null,
      };
      tickets.push(ticket);
      return ticket;
    },

    async replyTicket(ticketId, reply) {
      const ticket = tickets.find((t) => t.id === ticketId);
      if (!ticket) return undefined;
      ticket.reply = reply;
      ticket.status = "replied";
      ticket.firstResponseAt = ticket.firstResponseAt ?? now();
      return ticket;
    },

    async setKill(target, on) {
      if (on) kill.add(target);
      else kill.delete(target);
    },

    async isKilled(target) {
      return kill.has("global") || kill.has(target);
    },

    async hitRateLimit(bucket, limit) {
      const window = Math.floor(Date.now() / 60_000);
      const current = rate.get(bucket);
      if (!current || current.window !== window) {
        rate.set(bucket, { window, count: 1 });
        return false;
      }
      current.count += 1;
      return current.count > limit;
    },

    async forceCreditBalance(accountId, credits) {
      const account = accounts.get(accountId);
      if (account) account.creditBalance = credits;
    },

    async setPreferredProduct(accountId, product) {
      const account = accounts.get(accountId);
      if (account) account.preferredProduct = product;
    },

    async setIntelligencePlan(accountId, plan) {
      const account = accounts.get(accountId);
      if (account) account.intelligencePlan = plan;
    },

    async createSavedList(accountId, name, product = "leads") {
      const list: SavedList = {
        id: id("lst"),
        accountId,
        product,
        name: name.slice(0, 80) || "Untitled list",
        createdAt: now(),
        items: [],
      };
      savedLists.push(list);
      return list;
    },

    async addSavedListItem(accountId, listId, item) {
      const list = savedLists.find((l) => l.id === listId && l.accountId === accountId);
      if (!list) return undefined;
      list.items.push({
        ...item,
        id: id("lsi"),
        listId,
        createdAt: now(),
      });
      return list;
    },

    async listSavedLists(accountId, product) {
      return savedLists.filter((l) => l.accountId === accountId && (!product || l.product === product));
    },

    async flagExpansion(accountId, flag) {
      const account = accounts.get(accountId);
      if (account) account.expansionFlag = flag;
    },

    async grantPayment(input) {
      if (payments.has(input.stripeEventId)) return { granted: false, duplicate: true };
      payments.add(input.stripeEventId);
      await store.grant(input.accountId, input.credits, `stripe_test_${input.packId}`);
      const account = accounts.get(input.accountId);
      if (account) account.paidCentsLifetime += input.amountCents;
      paymentRows.push({
        id: id("pay"),
        accountId: input.accountId,
        packId: input.packId,
        credits: input.credits,
        amountCents: input.amountCents,
        stripeEventId: input.stripeEventId,
        mode: input.mode,
        createdAt: now(),
      });
      return { granted: true, duplicate: false };
    },

    async setVerifyEntitlement(accountId, entitlement) {
      const account = accounts.get(accountId);
      if (!account) throw new Error("billing_account_missing");
      account.verifyPaid = entitlement.paid;
      account.verifyChecksRemaining = entitlement.checksRemaining;
      account.verifyPeriodEnd = entitlement.periodEnd;
    },

    async consumeVerifyCheck(accountId) {
      const account = accounts.get(accountId);
      if (!account?.verifyPaid) return { ok: false as const, code: "not_paid" };
      if (!account.verifyPeriodEnd || Date.parse(account.verifyPeriodEnd) <= Date.now()) {
        return { ok: false as const, code: "period_expired" };
      }
      if (account.verifyChecksRemaining <= 0) return { ok: false as const, code: "quota_exhausted" };
      account.verifyChecksRemaining -= 1;
      return { ok: true as const, remaining: account.verifyChecksRemaining };
    },

    data,
  };

  return store;
}

const globalStore = globalThis as unknown as {
  __noroDataStore?: NoroDataStore;
};

export function shouldUsePrismaStore(): boolean {
  if (process.env.NORO_DATA_STORE === "memory") return false;
  if (process.env.NODE_TEST_CONTEXT && process.env.NORO_DATA_PERSIST_TEST !== "1") {
    return false;
  }
  const url = process.env.DATABASE_URL?.trim() ?? "";
  return Boolean(url) && !url.startsWith("file:");
}

export function getStore(): NoroDataStore {
  if (!globalStore.__noroDataStore) {
    if (shouldUsePrismaStore()) {
      // Lazy load so memory-only unit tests do not construct Prisma.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { createPrismaStore } = require("./persist") as typeof import("./persist");
      globalStore.__noroDataStore = createPrismaStore();
    } else {
      globalStore.__noroDataStore = createMemoryStore();
    }
  }
  return globalStore.__noroDataStore;
}

export function resetStore() {
  globalStore.__noroDataStore = createMemoryStore();
  return globalStore.__noroDataStore;
}

export function setStore(store: NoroDataStore) {
  globalStore.__noroDataStore = store;
  return store;
}
