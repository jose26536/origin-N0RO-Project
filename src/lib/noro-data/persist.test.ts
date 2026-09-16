import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { PrismaClient } from "@prisma/client";
import { createGateway } from "./gateway";
import { createPrismaStore } from "./persist";
import { ProviderRouter } from "./router";
import type { DataProvider, ProviderFetchResult } from "./types";

const TEST_DB =
  process.env.NORO_DATA_TEST_DATABASE_URL ??
  "postgresql://noro@127.0.0.1:5433/noro_data";

function okFx(n = 1): ProviderFetchResult {
  return {
    ok: true,
    raw: {},
    normalized: {
      fields: {
        base: { provenance: "raw", value: "EUR" },
        n: { provenance: "raw", value: n },
      },
    },
    costUsd: 0.00001,
    costKind: "ASSUMPTION",
  };
}

function mockFx(): DataProvider {
  return {
    id: "frankfurter-ecb",
    capabilityId: "fx.latest",
    supports: (action) => action === "latest" || action === "convert",
    estimateCost: () => ({ amountUsd: 0, kind: "ASSUMPTION", note: "test" }),
    async fetch(input) {
      return okFx(Number(input.n ?? 1));
    },
    normalize: () => ({ fields: {} }),
    async health() {
      return "up";
    },
    usage: () => ({ requests: 1, errors: 0 }),
  };
}

describe("NORO Data Postgres persistence", () => {
  let prisma: PrismaClient;
  let db = false;

  before(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: TEST_DB } } });
    try {
      await prisma.$connect();
      db = true;
    } catch {
      db = false;
    }
  });

  it("persists keys and usage across a new Prisma client (restart)", async (t) => {
    if (!db) {
      t.skip("Postgres test DB not available");
      return;
    }
    const storeA = createPrismaStore(prisma);
    const email = `persist-${Date.now()}@example.com`;
    const account = await storeA.createAccount(email);
    const issued = await storeA.issueKey(account.id, "primary", ["*"]);
    const secret = issued.plaintextOnce!;
    const gw = createGateway({
      store: storeA,
      router: new ProviderRouter([mockFx()]),
    });
    const first = await gw.handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { n: Date.now() },
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.meta.creditBalance, 499);

    const prismaB = new PrismaClient({ datasources: { db: { url: TEST_DB } } });
    const storeB = createPrismaStore(prismaB);
    const found = await storeB.findKey(secret);
    assert.ok(found);
    assert.equal(found?.hash, issued.hash);
    assert.equal(found?.plaintextOnce, undefined);
    const usage = await storeB.listUsage(account.id);
    assert.ok(usage.some((u) => u.status === "ok" && u.credits === 1));
    const after = await storeB.getAccount(account.id);
    assert.equal(after?.creditBalance, 499);

    const stillWorks = await createGateway({
      store: storeB,
      router: new ProviderRouter([mockFx()]),
    }).handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { n: Date.now() + 1 },
    });
    assert.equal(stillWorks.ok, true);

    await storeB.revokeKey(account.id, issued.id);
    const prismaC = new PrismaClient({ datasources: { db: { url: TEST_DB } } });
    const storeC = createPrismaStore(prismaC);
    const revoked = await storeC.findKey(secret);
    assert.equal(revoked, undefined);
    const rejected = await createGateway({
      store: storeC,
      router: new ProviderRouter([mockFx()]),
    }).handle({
      apiKey: secret,
      category: "fx",
      action: "latest",
      input: { n: 99 },
    });
    assert.equal(rejected.ok, false);
    if (!rejected.ok) assert.equal(rejected.code, "unauthorized");
    await prismaB.$disconnect();
    await prismaC.$disconnect();
  });

  it("does not overspend credits under concurrent debit", async (t) => {
    if (!db) {
      t.skip("Postgres test DB not available");
      return;
    }
    const store = createPrismaStore(prisma);
    const account = await store.createAccount(`race-${Date.now()}@example.com`);
    await store.forceCreditBalance(account.id, 5);
    const key = await store.issueKey(account.id, "race", ["*"]);
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockFx()]),
    });
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        gw.handle({
          apiKey: key.plaintextOnce!,
          category: "fx",
          action: "latest",
          input: { n: 10_000 + i },
        }),
      ),
    );
    const ok = results.filter((r) => r.ok).length;
    const denied = results.filter((r) => !r.ok && r.code === "insufficient_credits").length;
    const final = await store.getAccount(account.id);
    assert.ok(final);
    assert.equal(final!.creditBalance >= 0, true);
    assert.ok(ok <= 5);
    assert.ok(ok + denied === 20);
    assert.equal(final!.creditBalance, 5 - ok);
  });

  it("persists password hashes and webhook receipts", async (t) => {
    if (!db) {
      t.skip("Postgres test DB not available");
      return;
    }
    const store = createPrismaStore(prisma);
    const account = await store.createAccount(`auth-${Date.now()}@example.com`);
    await store.setPasswordHash(account.id, "bcrypt-hash-placeholder");
    assert.equal(await store.getPasswordHash(account.id), "bcrypt-hash-placeholder");
    await store.recordWebhookEvent({
      stripeEventId: `evt_${Date.now()}`,
      type: "checkout.session.completed",
      livemode: false,
      outcome: "granted",
    });
    const events = await store.listWebhookEvents(5);
    assert.ok(events.some((e) => e.outcome === "granted" && e.livemode === false));
  });
});
