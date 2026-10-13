import type { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { prisma as defaultPrisma } from "../db";
import { PORTFOLIO_POLICY } from "./policy";
import {
  hashSecret,
  id,
  NORO_DATA_KEY_PREFIX,
  now,
  type DebitResult,
  type HoldRecord,
  type NoroDataStore,
} from "./store";
import { createPrismaDataLayer } from "./data-layer";
import {
  isIntelligencePlanId,
  isNoroProductId,
} from "./products";
import type {
  AccountRecord,
  ApiKeyRecord,
  LedgerEntry,
  MarginLedgerRow,
  PaymentRecord,
  SavedList,
  SavedListItem,
  SupportTicket,
  UsageEvent,
  WebhookEventRecord,
} from "./types";

type AccountRow = {
  id: string;
  email: string;
  plan: string;
  creditBalance: number;
  killSwitch: boolean;
  expansionFlag: string | null;
  preferredProduct?: string | null;
  intelligencePlan?: string | null;
  paidCentsLifetime: number;
  external: boolean;
  verifyPaid?: boolean | null;
  verifyChecksRemaining?: number | null;
  verifyPeriodEnd?: Date | null;
  createdAt: Date;
};

type KeyRow = {
  id: string;
  accountId: string;
  name: string;
  prefix: string;
  hash: string;
  scopes: string;
  revokedAt: Date | null;
  createdAt: Date;
  lastUsedAt: Date | null;
};

function toAccount(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    email: row.email,
    plan: (row.plan as AccountRecord["plan"]) || "sandbox",
    creditBalance: row.creditBalance,
    killSwitch: row.killSwitch,
    createdAt: row.createdAt.toISOString(),
    expansionFlag: (row.expansionFlag as AccountRecord["expansionFlag"]) ?? null,
    preferredProduct: isNoroProductId(row.preferredProduct) ? row.preferredProduct : null,
    intelligencePlan: isIntelligencePlanId(row.intelligencePlan) ? row.intelligencePlan : "trial",
    paidCentsLifetime: row.paidCentsLifetime,
    external: row.external,
    verifyPaid: Boolean(row.verifyPaid),
    verifyChecksRemaining: row.verifyChecksRemaining ?? 0,
    verifyPeriodEnd: row.verifyPeriodEnd ? row.verifyPeriodEnd.toISOString() : null,
  };
}

function parseListPayload(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* stored as JSON text */
  }
  return {};
}

function toSavedList(
  row: { id: string; accountId: string; product: string; name: string; createdAt: Date },
  items: SavedListItem[] = [],
): SavedList {
  return {
    id: row.id,
    accountId: row.accountId,
    product: isNoroProductId(row.product) ? row.product : "leads",
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    items,
  };
}

function parseScopes(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* scopes stored as comma list */
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toKey(row: KeyRow, plaintextOnce?: string): ApiKeyRecord {
  return {
    id: row.id,
    accountId: row.accountId,
    name: row.name,
    prefix: row.prefix,
    hash: row.hash,
    plaintextOnce,
    scopes: parseScopes(row.scopes),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
  };
}

function toUsage(row: {
  id: string;
  accountId: string;
  keyId: string;
  endpoint: string;
  provider: string;
  credits: number;
  cogsUsd: number;
  latencyMs: number;
  cacheHit: boolean;
  status: string;
  errorCode: string | null;
  origin?: string | null;
  createdAt: Date;
}): UsageEvent {
  return {
    id: row.id,
    accountId: row.accountId,
    keyId: row.keyId,
    endpoint: row.endpoint,
    provider: row.provider,
    credits: row.credits,
    cogsUsd: row.cogsUsd,
    latencyMs: row.latencyMs,
    cacheHit: row.cacheHit,
    status: row.status === "ok" ? "ok" : "error",
    errorCode: row.errorCode ?? undefined,
    origin: row.origin ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createPrismaStore(client: PrismaClient = defaultPrisma): NoroDataStore {
  const plaintextOnce = new Map<string, string>();
  const rateFallback = new Map<string, { window: number; count: number }>();
  const memoryHolds = new Map<string, HoldRecord>();
  const memoryIdempotency = new Map<string, Record<string, unknown>>();
  const data = createPrismaDataLayer(client);

  const store: NoroDataStore = {
    async createAccount(email, opts) {
      const normalized = email.trim().toLowerCase();
      return client.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('noro-account-email'), hashtext(${normalized}))`;
        const existing = await tx.noroDataAccount.findUnique({ where: { email: normalized } });
        if (existing) {
          if (opts?.rejectExisting) throw new Error("account_exists");
          return toAccount(existing);
        }
        const account = await tx.noroDataAccount.create({ data: {
          id: id("acct"), email: normalized, passwordHash: opts?.passwordHash ?? null,
          plan: "sandbox", creditBalance: PORTFOLIO_POLICY.freeTierCredits, external: opts?.external ?? true,
        } });
        await tx.noroDataLedger.create({ data: {
          id: id("led"), accountId: account.id, delta: account.creditBalance, reason: "free_tier_grant",
        } });
        return toAccount(account);
      });
    },

    async linkVerifiedIdentity(subject, email) {
      const normalized = email.trim().toLowerCase();
      const bindingId = `auth:supabase:v1:${subject}`;
      return client.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('noro-supabase-subject'), hashtext(${subject}))`;
        const binding = await tx.noroDataIdempotency.findUnique({ where: { id: bindingId } });
        if (binding) {
          const account = await tx.noroDataAccount.findUnique({ where: { id: binding.accountId } });
          if (!account) throw new Error("identity_account_missing");
          return { account: toAccount(account), created: false };
        }
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('noro-account-email'), hashtext(${normalized}))`;
        let account = await tx.noroDataAccount.findUnique({ where: { email: normalized } });
        const created = !account;
        if (!account) {
          account = await tx.noroDataAccount.create({ data: {
            id: id("acct"), email: normalized, external: true, creditBalance: PORTFOLIO_POLICY.freeTierCredits,
          } });
          await tx.noroDataLedger.create({ data: {
            id: id("led"), accountId: account.id, delta: account.creditBalance, reason: "free_tier_grant",
          } });
        }
        // Reserved namespace in the existing durable store; no new schema or tokens.
        await tx.noroDataIdempotency.create({ data: { id: bindingId, accountId: account.id, body: '{"kind":"supabase_identity_v1"}' } });
        return { account: toAccount(account), created };
      });
    },

    async issueKey(accountId, name, scopes) {
      const secret = `${NORO_DATA_KEY_PREFIX}${randomBytes(18).toString("hex")}`;
      const record = await client.noroDataApiKey.create({
        data: {
          id: id("key"),
          accountId,
          name,
          prefix: secret.slice(0, 16),
          hash: hashSecret(secret),
          scopes: JSON.stringify(scopes),
        },
      });
      plaintextOnce.set(record.id, secret);
      return toKey(record, secret);
    },

    async findKey(plaintext) {
      const secret = typeof plaintext === "string" ? plaintext.trim() : "";
      if (!secret || !secret.startsWith(NORO_DATA_KEY_PREFIX)) return undefined;
      const row = await client.noroDataApiKey.findUnique({
        where: { hash: hashSecret(secret) },
      });
      if (!row || row.revokedAt) return undefined;
      return toKey(row, plaintextOnce.get(row.id));
    },

    async findActiveKey(accountId) {
      const row = await client.noroDataApiKey.findFirst({
        where: { accountId, revokedAt: null },
        orderBy: { createdAt: "desc" },
      });
      if (!row) return undefined;
      return toKey(row, plaintextOnce.get(row.id));
    },

    async getAccount(accountId) {
      const row = await client.noroDataAccount.findUnique({ where: { id: accountId } });
      return row ? toAccount(row) : undefined;
    },

    async findAccountByEmail(email) {
      const row = await client.noroDataAccount.findUnique({
        where: { email: email.trim().toLowerCase() },
      });
      return row ? toAccount(row) : undefined;
    },

    async listKeys(accountId) {
      const rows = await client.noroDataApiKey.findMany({
        where: { accountId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((row) => toKey(row, plaintextOnce.get(row.id)));
    },

    async quotaUsed(bucket) {
      const row = await client.noroDataRateWindow.findUnique({ where: { bucket_window: { bucket, window: 0 } } });
      return row?.count ?? 0;
    },
    async adjustQuota(bucket, amount, limit) {
      if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(limit) || limit < 0 || amount > limit) return false;
      // Existing durable counters; one atomic conditional update, no schema or billing change.
      await client.noroDataRateWindow.upsert({ where: { bucket_window: { bucket, window: 0 } },
        create: { id: id("quota"), bucket, window: 0, count: 0 }, update: {} });
      const changed = await client.noroDataRateWindow.updateMany({
        where: { bucket, window: 0, count: { gte: Math.max(0, -amount), lte: limit - amount } },
        data: { count: { increment: amount } },
      });
      return changed.count === 1;
    },
    async listUsage(accountId, limit = 50) {
      const rows = await client.noroDataUsage.findMany({
        where: { accountId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map(toUsage);
    },

    async listTickets(accountId) {
      const rows = await client.noroDataTicket.findMany({
        where: { accountId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((t) => ({
        id: t.id,
        accountId: t.accountId,
        subject: t.subject,
        body: t.body,
        status: (t.status as SupportTicket["status"]) || "open",
        createdAt: t.createdAt.toISOString(),
        firstResponseAt: t.firstResponseAt ? t.firstResponseAt.toISOString() : null,
        reply: t.reply ?? undefined,
      }));
    },

    async listLedger(accountId, limit = 30) {
      const rows = await client.noroDataLedger.findMany({
        where: { accountId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map(
        (row): LedgerEntry => ({
          id: row.id,
          accountId: row.accountId,
          delta: row.delta,
          reason: row.reason,
          endpoint: row.endpoint ?? undefined,
          requestId: row.requestId ?? undefined,
          createdAt: row.createdAt.toISOString(),
        }),
      );
    },

    async listAccounts() {
      const rows = await client.noroDataAccount.findMany({ orderBy: { createdAt: "desc" } });
      return rows.map(toAccount);
    },

    async listAllUsage() {
      const rows = await client.noroDataUsage.findMany({
        orderBy: { createdAt: "desc" },
        take: 500,
      });
      return rows.map(toUsage);
    },

    async listAllTickets() {
      const rows = await client.noroDataTicket.findMany({ orderBy: { createdAt: "desc" } });
      return rows.map((t) => ({
        id: t.id,
        accountId: t.accountId,
        subject: t.subject,
        body: t.body,
        status: (t.status as SupportTicket["status"]) || "open",
        createdAt: t.createdAt.toISOString(),
        firstResponseAt: t.firstResponseAt ? t.firstResponseAt.toISOString() : null,
        reply: t.reply ?? undefined,
      }));
    },

    async listKill() {
      const rows = await client.noroDataKillSwitch.findMany({ where: { on: true } });
      return rows.map((r) => r.id);
    },

    async listPayments() {
      try {
        const rows = await client.noroDataPayment.findMany({
          orderBy: { createdAt: "desc" },
          take: 200,
        });
        return rows.map(
          (row): PaymentRecord => ({
            id: row.id,
            accountId: row.accountId,
            packId: row.packId,
            credits: row.credits,
            amountCents: row.amountCents,
            stripeEventId: row.stripeEventId,
            mode: row.mode,
            createdAt: row.createdAt.toISOString(),
          }),
        );
      } catch {
        return [];
      }
    },

    async recordWebhookEvent(input) {
      try {
        await client.noroDataWebhookEvent.create({
          data: {
            id: id("wh"),
            stripeEventId: input.stripeEventId,
            type: input.type,
            livemode: input.livemode,
            outcome: input.outcome,
          },
        });
      } catch {
        /* unique event id or table missing */
      }
    },

    async listWebhookEvents(limit = 50) {
      try {
        const rows = await client.noroDataWebhookEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: limit,
        });
        return rows.map(
          (row): WebhookEventRecord => ({
            id: row.id,
            stripeEventId: row.stripeEventId,
            type: row.type,
            livemode: row.livemode,
            outcome: row.outcome,
            createdAt: row.createdAt.toISOString(),
          }),
        );
      } catch {
        return [];
      }
    },

    async setPasswordHash(accountId, hash) {
      try {
        await client.noroDataAccount.update({
          where: { id: accountId },
          data: { passwordHash: hash },
        });
      } catch {
        /* column may be applying */
      }
    },

    async getPasswordHash(accountId) {
      try {
        const row = await client.noroDataAccount.findUnique({
          where: { id: accountId },
          select: { passwordHash: true },
        });
        return row?.passwordHash ?? null;
      } catch {
        return null;
      }
    },

    async revokeKey(accountId, keyId) {
      const row = await client.noroDataApiKey.findUnique({ where: { id: keyId } });
      if (!row || row.accountId !== accountId) return false;
      await client.noroDataApiKey.update({
        where: { id: keyId },
        data: { revokedAt: new Date() },
      });
      plaintextOnce.delete(keyId);
      return true;
    },

    async rotateKey(accountId, keyId, name) {
      const previous = await client.noroDataApiKey.findUnique({ where: { id: keyId } });
      if (!previous || previous.accountId !== accountId) return undefined;
      await store.revokeKey(accountId, keyId);
      return store.issueKey(accountId, name ?? previous.name, parseScopes(previous.scopes));
    },

    async debit(accountId, credits, reason, endpoint, requestId): Promise<DebitResult> {
      return client.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ creditBalance: number }>>`
          UPDATE "NoroDataAccount"
          SET "creditBalance" = "creditBalance" - ${credits},
              "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${accountId} AND "creditBalance" >= ${credits}
          RETURNING "creditBalance"
        `;
        if (rows.length !== 1) return { ok: false as const };
        await tx.noroDataLedger.create({
          data: {
            id: id("led"),
            accountId,
            delta: -credits,
            reason,
            endpoint,
            requestId,
          },
        });
        return { ok: true as const, creditBalance: Number(rows[0]!.creditBalance) };
      });
    },

    async reserveCredits(input) {
      if (input.idempotencyKey) {
        const memExisting = [...memoryHolds.values()].find(
          (h) =>
            h.accountId === input.accountId &&
            h.idempotencyKey === input.idempotencyKey &&
            h.status !== "refunded",
        );
        if (memExisting) {
          const account = await store.getAccount(input.accountId);
          return { ok: true as const, hold: memExisting, creditBalance: account?.creditBalance ?? 0 };
        }
        try {
          const existing = await client.noroDataHold.findFirst({
            where: {
              accountId: input.accountId,
              idempotencyKey: input.idempotencyKey,
              status: { not: "refunded" },
            },
          });
          if (existing) {
            const account = await store.getAccount(input.accountId);
            const hold: HoldRecord = {
              id: existing.id,
              accountId: existing.accountId,
              requestId: existing.requestId,
              credits: existing.credits,
              status: existing.status as HoldRecord["status"],
              idempotencyKey: existing.idempotencyKey ?? undefined,
              createdAt: existing.createdAt.toISOString(),
            };
            memoryHolds.set(hold.id, hold);
            return {
              ok: true as const,
              hold,
              creditBalance: account?.creditBalance ?? 0,
            };
          }
        } catch {
          /* hold table may be absent until additive SQL */
        }
      }
      const debited = await store.debit(
        input.accountId,
        input.credits,
        "reserve",
        input.endpoint,
        input.requestId,
      );
      if (!debited.ok) return { ok: false as const, code: "insufficient_credits" };
      const hold: HoldRecord = {
        id: id("hold"),
        accountId: input.accountId,
        requestId: input.requestId,
        credits: input.credits,
        status: "held",
        idempotencyKey: input.idempotencyKey,
        createdAt: now(),
      };
      memoryHolds.set(hold.id, hold);
      try {
        await client.noroDataHold.create({
          data: {
            id: hold.id,
            accountId: hold.accountId,
            requestId: hold.requestId,
            credits: hold.credits,
            status: "held",
            idempotencyKey: hold.idempotencyKey,
          },
        });
      } catch {
        /* memory-only hold if table missing */
      }
      return {
        ok: true as const,
        hold,
        creditBalance: debited.creditBalance,
      };
    },

    async settleHold(holdId) {
      const mem = memoryHolds.get(holdId);
      if (mem && mem.status === "held") mem.status = "settled";
      try {
        const row = await client.noroDataHold.findUnique({ where: { id: holdId } });
        if (row && row.status === "held") {
          await client.noroDataHold.update({ where: { id: holdId }, data: { status: "settled" } });
          return true;
        }
        if (row && row.status === "settled") return true;
      } catch {
        /* optional table */
      }
      return Boolean(mem && mem.status === "settled");
    },

    async refundHold(holdId) {
      const mem = memoryHolds.get(holdId);
      if (mem && mem.status === "held") {
        await store.grant(mem.accountId, mem.credits, "reserve_refund");
        mem.status = "refunded";
        try {
          await client.noroDataHold.update({ where: { id: holdId }, data: { status: "refunded" } });
        } catch {
          /* optional table */
        }
        return true;
      }
      try {
        const row = await client.noroDataHold.findUnique({ where: { id: holdId } });
        if (!row || row.status !== "held") return false;
        await store.grant(row.accountId, row.credits, "reserve_refund");
        await client.noroDataHold.update({ where: { id: holdId }, data: { status: "refunded" } });
        return true;
      } catch {
        return false;
      }
    },

    async getIdempotentResponse(accountId, key) {
      const mem = memoryIdempotency.get(`${accountId}:${key}`);
      if (mem) return mem;
      try {
        const row = await client.noroDataIdempotency.findUnique({
          where: { id: `${accountId}:${key}` },
        });
        if (!row) return undefined;
        return JSON.parse(row.body) as Record<string, unknown>;
      } catch {
        return undefined;
      }
    },

    async putIdempotentResponse(accountId, key, body) {
      memoryIdempotency.set(`${accountId}:${key}`, body);
      try {
        await client.noroDataIdempotency.upsert({
          where: { id: `${accountId}:${key}` },
          create: {
            id: `${accountId}:${key}`,
            accountId,
            body: JSON.stringify(body),
          },
          update: { body: JSON.stringify(body) },
        });
      } catch {
        /* optional table */
      }
    },

    async grant(accountId, credits, reason) {
      await client.$transaction(async (tx) => {
        await tx.noroDataAccount.update({
          where: { id: accountId },
          data: { creditBalance: { increment: credits } },
        });
        await tx.noroDataLedger.create({
          data: {
            id: id("led"),
            accountId,
            delta: credits,
            reason,
          },
        });
      });
    },

    async recordUsage(event) {
      await client.noroDataUsage.create({
        data: {
          id: id("use"),
          accountId: event.accountId,
          keyId: event.keyId,
          endpoint: event.endpoint,
          provider: event.provider,
          credits: event.credits,
          cogsUsd: event.cogsUsd,
          latencyMs: event.latencyMs,
          cacheHit: event.cacheHit,
          status: event.status,
          errorCode: event.errorCode,
          ...(event.origin ? { origin: event.origin } : {}),
        },
      });
    },

    async recordMargin(row) {
      const ts = now();
      const saved: MarginLedgerRow = {
        ...row,
        id: id("mgn"),
        timestamp: row.timestamp ?? ts,
        createdAt: ts,
      };
      try {
        await client.noroDataMarginLedger.create({
          data: {
            id: saved.id,
            accountId: saved.customerId,
            keyId: saved.noroApiKeyId,
            requestId: saved.requestId,
            endpoint: saved.endpoint,
            provider: saved.provider,
            origin: saved.origin,
            providerUnits: saved.providerUnits,
            providerCostUsd: saved.providerCostUsd,
            customerCreditsCharged: saved.customerCreditsCharged,
            customerRevenueUsd: saved.customerRevenueUsd,
            grossMarginUsd: saved.grossMarginUsd,
            grossMarginPercent: saved.grossMarginPercent ?? undefined,
            storeHit: saved.storeHit,
            createdAt: new Date(saved.createdAt),
          },
        });
      } catch {
        /* additive table applied on Fly boot; memory-less persist still records usage */
      }
      return saved;
    },

    async listMarginLedger(limit = 100) {
      try {
        const rows = await client.noroDataMarginLedger.findMany({
          orderBy: { createdAt: "desc" },
          take: limit,
        });
        return rows.map(
          (r): MarginLedgerRow => ({
            id: r.id,
            customerId: r.accountId,
            noroApiKeyId: r.keyId,
            requestId: r.requestId,
            endpoint: r.endpoint,
            provider: r.provider,
            origin: r.origin,
            providerUnits: r.providerUnits,
            providerCostUsd: r.providerCostUsd,
            customerCreditsCharged: r.customerCreditsCharged,
            customerRevenueUsd: r.customerRevenueUsd,
            grossMarginUsd: r.grossMarginUsd,
            grossMarginPercent: r.grossMarginPercent,
            storeHit: r.storeHit,
            timestamp: r.createdAt.toISOString(),
            createdAt: r.createdAt.toISOString(),
          }),
        );
      } catch {
        return [];
      }
    },

    async touchKey(keyId) {
      await client.noroDataApiKey.update({
        where: { id: keyId },
        data: { lastUsedAt: new Date() },
      });
    },

    async openTicket(accountId, subject, body) {
      const ticket = await client.noroDataTicket.create({
        data: {
          id: id("tkt"),
          accountId,
          subject,
          body,
          status: "open",
        },
      });
      return {
        id: ticket.id,
        accountId: ticket.accountId,
        subject: ticket.subject,
        body: ticket.body,
        status: "open",
        createdAt: ticket.createdAt.toISOString(),
        firstResponseAt: null,
      };
    },

    async replyTicket(ticketId, reply) {
      const existing = await client.noroDataTicket.findUnique({ where: { id: ticketId } });
      if (!existing) return undefined;
      const ticket = await client.noroDataTicket.update({
        where: { id: ticketId },
        data: {
          reply,
          status: "replied",
          firstResponseAt: existing.firstResponseAt ?? new Date(),
        },
      });
      return {
        id: ticket.id,
        accountId: ticket.accountId,
        subject: ticket.subject,
        body: ticket.body,
        status: "replied",
        createdAt: ticket.createdAt.toISOString(),
        firstResponseAt: ticket.firstResponseAt?.toISOString() ?? now(),
        reply: ticket.reply ?? undefined,
      };
    },

    async setKill(target, on) {
      await client.noroDataKillSwitch.upsert({
        where: { id: target },
        create: { id: target, on, updatedAt: new Date() },
        update: { on },
      });
    },

    async isKilled(target) {
      const rows = await client.noroDataKillSwitch.findMany({
        where: { id: { in: ["global", target] }, on: true },
      });
      return rows.length > 0;
    },

    async hitRateLimit(bucket, limit) {
      const window = Math.floor(Date.now() / 60_000);
      try {
        await client.$executeRaw`
          INSERT INTO "NoroDataRateWindow" ("id", "bucket", "window", "count", "updatedAt")
          VALUES (${id("rw")}, ${bucket}, ${window}, 1, CURRENT_TIMESTAMP)
          ON CONFLICT ("bucket", "window")
          DO UPDATE SET "count" = "NoroDataRateWindow"."count" + 1,
                        "updatedAt" = CURRENT_TIMESTAMP
        `;
        const row = await client.noroDataRateWindow.findUnique({
          where: { bucket_window: { bucket, window } },
        });
        return (row?.count ?? 1) > limit;
      } catch {
        const current = rateFallback.get(bucket);
        if (!current || current.window !== window) {
          rateFallback.set(bucket, { window, count: 1 });
          return false;
        }
        current.count += 1;
        return current.count > limit;
      }
    },

    async forceCreditBalance(accountId, credits) {
      await client.noroDataAccount.update({
        where: { id: accountId },
        data: { creditBalance: credits },
      });
    },

    async setPreferredProduct(accountId, product) {
      try {
        await client.noroDataAccount.update({
          where: { id: accountId },
          data: { preferredProduct: product },
        });
      } catch {
        /* additive column applied on Fly boot */
      }
    },

    async setIntelligencePlan(accountId, plan) {
      try {
        await client.noroDataAccount.update({
          where: { id: accountId },
          data: { intelligencePlan: plan },
        });
      } catch {
        /* additive column applied on Fly boot */
      }
    },

    async createSavedList(accountId, name, product = "leads") {
      const list = {
        id: id("lst"),
        accountId,
        product,
        name: name.slice(0, 80) || "Untitled list",
        createdAt: new Date(),
      };
      try {
        const row = await client.noroDataSavedList.create({ data: list });
        return toSavedList(row, []);
      } catch {
        return toSavedList(list, []);
      }
    },

    async addSavedListItem(accountId, listId, item) {
      try {
        const list = await client.noroDataSavedList.findUnique({ where: { id: listId } });
        if (!list || list.accountId !== accountId) return undefined;
        await client.noroDataSavedListItem.create({
          data: {
            id: id("lsi"),
            listId,
            kind: item.kind,
            entityId: item.entityId,
            payload: JSON.stringify(item.payload ?? {}),
          },
        });
        const lists = await store.listSavedLists(accountId);
        return lists.find((row) => row.id === listId);
      } catch {
        return undefined;
      }
    },

    async listSavedLists(accountId, product) {
      try {
        const lists = await client.noroDataSavedList.findMany({
          where: { accountId, ...(product ? { product } : {}) },
          orderBy: { createdAt: "desc" },
        });
        const items = await client.noroDataSavedListItem.findMany({
          where: { listId: { in: lists.map((row) => row.id) } },
          orderBy: { createdAt: "asc" },
        });
        const byList = new Map<string, SavedListItem[]>();
        for (const row of items) {
          const next = byList.get(row.listId) ?? [];
          next.push({
            id: row.id,
            listId: row.listId,
            kind: row.kind as SavedListItem["kind"],
            entityId: row.entityId,
            payload: parseListPayload(row.payload),
            createdAt: row.createdAt.toISOString(),
          });
          byList.set(row.listId, next);
        }
        return lists.map((row) => toSavedList(row, byList.get(row.id) ?? []));
      } catch {
        return [];
      }
    },

    async flagExpansion(accountId, flag) {
      await client.noroDataAccount.update({
        where: { id: accountId },
        data: { expansionFlag: flag },
      });
    },

    async grantPayment(input) {
      const existing = await client.noroDataPayment.findUnique({
        where: { stripeEventId: input.stripeEventId },
      });
      if (existing) return { granted: false, duplicate: true };
      try {
        await client.$transaction(async (tx) => {
          await tx.noroDataPayment.create({
            data: {
              id: id("pay"),
              accountId: input.accountId,
              packId: input.packId,
              credits: input.credits,
              amountCents: input.amountCents,
              stripeEventId: input.stripeEventId,
              mode: input.mode,
            },
          });
          await tx.noroDataAccount.update({
            where: { id: input.accountId },
            data: {
              creditBalance: { increment: input.credits },
              paidCentsLifetime: { increment: input.amountCents },
            },
          });
          await tx.noroDataLedger.create({
            data: {
              id: id("led"),
              accountId: input.accountId,
              delta: input.credits,
              reason: `stripe_test_${input.packId}`,
            },
          });
        });
        return { granted: true, duplicate: false };
      } catch {
        const again = await client.noroDataPayment.findUnique({
          where: { stripeEventId: input.stripeEventId },
        });
        if (again) return { granted: false, duplicate: true };
        throw new Error("grant_payment_failed");
      }
    },

    async setVerifyEntitlement(accountId, entitlement) {
      await client.noroDataAccount.update({
        where: { id: accountId },
        data: {
          verifyPaid: entitlement.paid,
          verifyChecksRemaining: entitlement.checksRemaining,
          verifyPeriodEnd: entitlement.periodEnd ? new Date(entitlement.periodEnd) : null,
        },
      });
    },

    async consumeVerifyCheck(accountId) {
      return client.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ verifyChecksRemaining: number }>>`
          UPDATE "NoroDataAccount"
          SET "verifyChecksRemaining" = "verifyChecksRemaining" - 1, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${accountId} AND "verifyPaid" = true AND "verifyChecksRemaining" > 0
            AND "verifyPeriodEnd" > CURRENT_TIMESTAMP
          RETURNING "verifyChecksRemaining"
        `;
        if (!rows.length) return { ok: false as const, code: "quota_unavailable" };
        await tx.noroDataLedger.create({ data: {
          id: id("led"), accountId, delta: 0, reason: "verify_check_consumed", endpoint: "verify",
        } });
        return { ok: true as const, remaining: rows[0].verifyChecksRemaining };
      });
    },

    data,
  };

  void import("./owned-network/persist")
    .then(({ ensureOwnedCorpusReady }) => ensureOwnedCorpusReady())
    .catch(() => undefined);

  return store;
}
