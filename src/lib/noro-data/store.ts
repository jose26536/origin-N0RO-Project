import { createHash, randomBytes } from "node:crypto";
import type {
  AccountRecord,
  ApiKeyRecord,
  LedgerEntry,
  SupportTicket,
  UsageEvent,
} from "./types";
import { PORTFOLIO_POLICY } from "./policy";

export const NORO_DATA_KEY_PREFIX = "noro_";

function id(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function now() {
  return new Date().toISOString();
}

export type NoroDataStore = ReturnType<typeof createMemoryStore>;

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createMemoryStore() {
  const accounts = new Map<string, AccountRecord>();
  const keys = new Map<string, ApiKeyRecord>();
  const ledger: LedgerEntry[] = [];
  const usage: UsageEvent[] = [];
  const tickets: SupportTicket[] = [];
  const kill = new Set<string>();
  const rate = new Map<string, { window: number; count: number }>();

  return {
    accounts,
    keys,
    ledger,
    usage,
    tickets,
    kill,
    rate,

    createAccount(email: string, opts?: { external?: boolean }) {
      const account: AccountRecord = {
        id: id("acct"),
        email: email.trim().toLowerCase(),
        plan: "sandbox",
        creditBalance: PORTFOLIO_POLICY.freeTierCredits,
        killSwitch: false,
        createdAt: now(),
        expansionFlag: null,
        paidCentsLifetime: 0,
        external: opts?.external ?? true,
      };
      accounts.set(account.id, account);
      ledger.push({
        id: id("led"),
        accountId: account.id,
        delta: account.creditBalance,
        reason: "free_tier_grant",
        createdAt: now(),
      });
      return account;
    },

    issueKey(accountId: string, name: string, scopes: string[]) {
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

    findKey(plaintext: string): ApiKeyRecord | undefined {
      const secret = typeof plaintext === "string" ? plaintext.trim() : "";
      if (!secret || !secret.startsWith(NORO_DATA_KEY_PREFIX)) return undefined;
      const hashed = hashSecret(secret);
      for (const key of keys.values()) {
        if (key.hash === hashed && !key.revokedAt) return key;
      }
      return undefined;
    },

    revokeKey(accountId: string, keyId: string) {
      const key = keys.get(keyId);
      if (!key || key.accountId !== accountId) return false;
      key.revokedAt = now();
      key.plaintextOnce = undefined;
      return true;
    },

    rotateKey(accountId: string, keyId: string, name?: string) {
      const previous = keys.get(keyId);
      if (!previous || previous.accountId !== accountId) return undefined;
      this.revokeKey(accountId, keyId);
      return this.issueKey(accountId, name ?? previous.name, previous.scopes);
    },

    findAccountByEmail(email: string) {
      const needle = email.trim().toLowerCase();
      for (const a of accounts.values()) {
        if (a.email === needle) return a;
      }
      return undefined;
    },

    debit(accountId: string, credits: number, reason: string, endpoint: string, requestId: string) {
      const account = accounts.get(accountId);
      if (!account) return false;
      if (account.creditBalance < credits) return false;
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
      return true;
    },

    grant(accountId: string, credits: number, reason: string) {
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

    recordUsage(event: Omit<UsageEvent, "id" | "createdAt">) {
      usage.push({ ...event, id: id("use"), createdAt: now() });
    },

    openTicket(accountId: string, subject: string, body: string) {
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

    replyTicket(ticketId: string, reply: string) {
      const ticket = tickets.find((t) => t.id === ticketId);
      if (!ticket) return undefined;
      ticket.reply = reply;
      ticket.status = "replied";
      ticket.firstResponseAt = ticket.firstResponseAt ?? now();
      return ticket;
    },

    setKill(target: string, on: boolean) {
      if (on) kill.add(target);
      else kill.delete(target);
    },

    isKilled(target: string) {
      return kill.has("global") || kill.has(target);
    },

    hitRateLimit(bucket: string, limit: number) {
      const window = Math.floor(Date.now() / 60_000);
      const current = rate.get(bucket);
      if (!current || current.window !== window) {
        rate.set(bucket, { window, count: 1 });
        return false;
      }
      current.count += 1;
      return current.count > limit;
    },

    snapshot() {
      return {
        accounts: [...accounts.values()].map((a) => ({ ...a })),
        keys: [...keys.values()].map((k) => ({
          id: k.id,
          accountId: k.accountId,
          name: k.name,
          prefix: k.prefix,
          hash: k.hash,
          scopes: k.scopes,
          revokedAt: k.revokedAt,
          createdAt: k.createdAt,
          lastUsedAt: k.lastUsedAt,
        })),
        ledger: [...ledger],
        usage: [...usage],
        tickets: [...tickets],
        kill: [...kill],
      };
    },
  };
}

const globalStore = globalThis as unknown as {
  __noroDataStore?: NoroDataStore;
};

export function getStore(): NoroDataStore {
  if (!globalStore.__noroDataStore) {
    globalStore.__noroDataStore = createMemoryStore();
  }
  return globalStore.__noroDataStore;
}

export function resetStore() {
  globalStore.__noroDataStore = createMemoryStore();
  return globalStore.__noroDataStore;
}
