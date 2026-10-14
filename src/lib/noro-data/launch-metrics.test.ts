import assert from "node:assert/strict";
import { test } from "node:test";
import { isRealLaunchAccount } from "./launch-traffic";

test("known internal, staff and test accounts are excluded", () => {
  const prior = process.env.NORO_INTERNAL_ADMINS;
  process.env.NORO_INTERNAL_ADMINS = "owner@customer.com";
  try {
    for (const email of ["owner@customer.com", "launch-proof@example.com", "staff@n0ro.com", "smoke@customer.com"]) assert.equal(isRealLaunchAccount({ email, external: true }), false);
    assert.equal(isRealLaunchAccount({ email: "person@customer.com", external: false }), false);
    assert.equal(isRealLaunchAccount({ email: "person@customer.com", external: true }), true);
  } finally { if (prior === undefined) delete process.env.NORO_INTERNAL_ADMINS; else process.env.NORO_INTERNAL_ADMINS = prior; }
});

test("metrics use rolling windows, unique users, LIVE payments, active MRR and protected access", async (t) => {
  process.env.DATABASE_URL ||= "postgresql://unused:unused@127.0.0.1:5432/unused";
  const { prisma } = await import("../db");
  const { launchMetrics } = await import("./launch-metrics");
  const restores: Array<() => void> = [];
  function stub(target: object, name: string, replacement: unknown) {
    const record = target as Record<string, unknown>;
    const original = record[name]; record[name] = replacement;
    restores.push(() => { record[name] = original; });
  }
  t.after(() => { for (const restore of restores.reverse()) restore(); });
  const now = Date.parse("2026-10-10T12:00:00Z");
  const hour = 3600000, day = 24 * hour;
  const usage = [
    { accountId: "real", endpoint: "ASK_RUNS", createdAt: new Date(now - hour), errorCode: null },
    { accountId: "real", endpoint: "ASK_RUNS", createdAt: new Date(now - 2 * day), errorCode: null },
    { accountId: "old", endpoint: "LEADS_RUNS", createdAt: new Date(now - 9 * day), errorCode: null },
    { accountId: "empty", endpoint: "LEADS_RUNS", createdAt: new Date(now - hour), errorCode: "empty_result" },
    { accountId: "real", endpoint: "API_SIGNUPS", createdAt: new Date(now - hour), errorCode: null },
    { accountId: "real", endpoint: "API_SIGNUPS", createdAt: new Date(now - hour), errorCode: null },
  ];
  stub(prisma.noroDataAccount, "findMany", async () => [
    ...["real", "old", "empty"].map(id => ({ id, email: `${id}@customer.com`, external: true })),
    { id: "test", email: "proof@example.com", external: true },
  ]);
  stub(prisma.noroDataUsage, "findMany", async (query: { where: { accountId: { in: string[] }; status: string } }) => {
    assert.deepEqual(query.where.accountId.in, ["real", "old", "empty"]); assert.equal(query.where.status, "ok"); return usage;
  });
  stub(prisma.noroDataRateWindow, "findMany", async () => [
    { bucket: "launch:VISITORS:a", window: (now - hour) / 1000, count: 1 },
    { bucket: "launch:VISITORS:a", window: (now - 2 * hour) / 1000, count: 1 },
    { bucket: "launch:VISITORS:b", window: (now - 2 * day) / 1000, count: 1 },
    { bucket: "launch:VERIFY_RUNS", window: (now - hour) / 1000, count: 3 },
    { bucket: "launch:TRIAL_USAGE:real:api", window: (now - hour) / 1000, count: 3 },
    { bucket: "launch:TRIAL_USAGE:test:api", window: (now - hour) / 1000, count: 100 },
    { bucket: "launch:TRIAL_CHECKOUT_STARTS", window: (now - hour) / 1000, count: 2 },
    { bucket: "launch:CHECKOUT_STARTS", window: (now - 9 * day) / 1000, count: 1 },
  ]);
  stub(prisma.noroDataPayment, "findMany", async (query: { where: { mode: string; amountCents: { gt: number }; accountId: { in: string[] } } }) => {
    assert.equal(query.where.mode, "live"); assert.equal(query.where.amountCents.gt, 0); assert.ok(!query.where.accountId.in.includes("test"));
    return [{ accountId: "real", createdAt: new Date(now - hour) }, { accountId: "real", createdAt: new Date(now - 2 * hour) }];
  });
  stub(prisma.noroDataBillingContract, "findMany", async (query: { where: { mode: string } }) => {
    assert.equal(query.where.mode, "live");
    const base = { product: "api", settled: ["invoice"], terminal: false, suspended: false, status: "active", periodEnd: (now + day) / 1000, amountCents: 4900 };
    return [{ ...base, trialStartedAt: (now-2*day)/1000, convertedAt: (now-hour)/1000 }, { ...base, status: "trialing", settled: [], trialStartedAt: (now-hour)/1000 }, { ...base, status: "canceled", settled: [], trialStartedAt: (now-hour)/1000, trialCanceledAt: (now-hour)/1000 }, { ...base, terminal: true }, { ...base, suspended: true }, { ...base, settled: [] }, { ...base, periodEnd: (now - day) / 1000 }, { ...base, product: "credits" }].map(c => ({ details: JSON.stringify(c) }));
  });
  const result = await launchMetrics(now);
  const [recent, week, all] = result.windows.map(w => w.values);
  assert.deepEqual(recent, { REAL_VISITORS: 1, ACTIVATED_USERS: 1, RETURNING_USERS: 1, VERIFY_RUNS: 3, API_SIGNUPS: 1, ASK_RUNS: 1, LEADS_RUNS: 1, CHECKOUT_STARTS: 0, PAID_USERS: 1, MRR: 49, VISITORS: 1, TRIAL_CHECKOUT_STARTS: 2, TRIALS_STARTED: 2, TRIAL_ACTIVATED_USERS: 1, TRIAL_USAGE: 3, TRIAL_TO_PAID: 1, CANCELED_TRIALS: 1 });
  assert.equal(week.REAL_VISITORS, 2); assert.equal(week.ASK_RUNS, 2);
  assert.equal(all.ACTIVATED_USERS, 2); assert.equal(all.LEADS_RUNS, 2); assert.equal(all.CHECKOUT_STARTS, 1);

  const { GET } = await import("../../app/internal/launch/route");
  const { NextRequest } = await import("next/server");
  const { runWithAuthRuntime } = await import("../auth/guards");
  const prior = process.env.NORO_INTERNAL_OPERATOR_KEY;
  process.env.NORO_INTERNAL_OPERATOR_KEY = "test-operator";
  try {
    const denied = await runWithAuthRuntime({ userId: null, operatorKey: null }, () => GET(new NextRequest("https://n0ro.com/internal/launch")));
    assert.equal(denied.status, 403); assert.equal(await denied.text(), "DENIED");
    const allowed = await runWithAuthRuntime({ userId: null, operatorKey: "test-operator" }, () => GET(new NextRequest("https://n0ro.com/internal/launch")));
    assert.equal(allowed.status, 200); assert.match(allowed.headers.get("cache-control")!, /no-store/); assert.match(allowed.headers.get("set-cookie")!, /noro_internal=1/);
    assert.match(await allowed.text(), /REAL_VISITORS/);
    stub(prisma.noroDataUsage, "findMany", async () => { throw new Error("unavailable"); });
    const unavailable = await runWithAuthRuntime({ userId: null, operatorKey: "test-operator" }, () => GET(new NextRequest("https://n0ro.com/internal/launch")));
    assert.equal(unavailable.status, 503);
  } finally { if (prior === undefined) delete process.env.NORO_INTERNAL_OPERATOR_KEY; else process.env.NORO_INTERNAL_OPERATOR_KEY = prior; }
});
