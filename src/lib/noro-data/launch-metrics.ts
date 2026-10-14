import { prisma } from "@/lib/db";
import type { BillingContract } from "./billing-state";
import { isRealLaunchAccount } from "./launch-traffic";
export const LAUNCH_MEASUREMENT_START = new Date("2026-09-28T21:50:00Z");
export async function launchMetrics(now = Date.now()) {
  const accounts = (await prisma.noroDataAccount.findMany({ where: { external: true }, select: { id: true, email: true, external: true } })).filter(isRealLaunchAccount);
  const ids = accounts.map(a => a.id);
  const [usage, counters, payments, rows] = await Promise.all([
    prisma.noroDataUsage.findMany({ where: { accountId: { in: ids }, status: "ok", createdAt: { gte: LAUNCH_MEASUREMENT_START } }, select: { accountId: true, endpoint: true, createdAt: true, errorCode: true } }),
    prisma.noroDataRateWindow.findMany({ where: { bucket: { startsWith: "launch:" } }, select: { bucket: true, window: true, count: true } }),
    prisma.noroDataPayment.findMany({ where: { accountId: { in: ids }, mode: "live", amountCents: { gt: 0 } }, select: { accountId: true, createdAt: true } }),
    prisma.noroDataBillingContract.findMany({ where: { accountId: { in: ids }, mode: "live" }, select: { details: true } }),
  ]);
  const contracts = rows.map(r => JSON.parse(r.details) as BillingContract);
  const mrr = contracts.filter(c => c.product !== "credits" && c.settled.length && !c.terminal && !c.suspended && c.status === "active" && c.periodEnd * 1000 > now).reduce((n, c) => n + c.amountCents / 100, 0);
  return { generatedAt: new Date(now).toISOString(), windows: [24 * 3600000, 7 * 86400000, Infinity].map((span, index) => {
    const since = Math.max(LAUNCH_MEASUREMENT_START.getTime(), now - span);
    const events = usage.filter(u => u.createdAt.getTime() >= since && u.createdAt.getTime() <= now);
    const counts = counters.filter(c => c.window * 1000 >= since && c.window * 1000 <= now);
    const runs = events.filter(u => ["VERIFY_RUNS", "ASK_RUNS", "LEADS_RUNS", "API_RUNS", "companies.search"].includes(u.endpoint) && u.errorCode !== "empty_result");
    const activated = new Set(runs.map(u => u.accountId));
    const returning = new Set(runs.filter(u => usage.some(prior => prior.accountId === u.accountId && ["VERIFY_RUNS", "ASK_RUNS", "LEADS_RUNS", "API_RUNS", "companies.search"].includes(prior.endpoint) && prior.errorCode !== "empty_result" && prior.createdAt.toISOString().slice(0, 10) < u.createdAt.toISOString().slice(0, 10))).map(u => u.accountId));
    const sum = (event: string) => counts.filter(c => c.bucket === `launch:${event}`).reduce((n, c) => n + c.count, 0);
    const trialUsage = counts.filter(c => c.bucket.startsWith("launch:TRIAL_USAGE:") && ids.includes(c.bucket.split(":")[2]));
    const inWindow = (seconds?: number) => Boolean(seconds && seconds * 1000 >= since && seconds * 1000 <= now);
    const count = (event: string) => events.filter(u => u.endpoint === event).length;
    return { label: ["Last 24h", "Last 7d", "All time"][index], values: {
      REAL_VISITORS: new Set(counts.filter(c => c.bucket.startsWith("launch:VISITORS:")).map(c => c.bucket)).size,
      ACTIVATED_USERS: activated.size, RETURNING_USERS: returning.size,
      VERIFY_RUNS: sum("VERIFY_RUNS"), API_SIGNUPS: new Set(events.filter(u => u.endpoint === "API_SIGNUPS").map(u => u.accountId)).size,
      ASK_RUNS: count("ASK_RUNS"), LEADS_RUNS: count("LEADS_RUNS"), CHECKOUT_STARTS: sum("CHECKOUT_STARTS"),
      PAID_USERS: new Set(payments.filter(p => p.createdAt.getTime() >= since && p.createdAt.getTime() <= now).map(p => p.accountId)).size,
      MRR: mrr,
      VISITORS: new Set(counts.filter(c => c.bucket.startsWith("launch:VISITORS:")).map(c => c.bucket)).size,
      TRIAL_CHECKOUT_STARTS: sum("TRIAL_CHECKOUT_STARTS"),
      TRIALS_STARTED: contracts.filter(c => inWindow(c.trialStartedAt)).length,
      TRIAL_ACTIVATED_USERS: new Set(trialUsage.map(c => c.bucket.split(":")[2])).size,
      TRIAL_USAGE: trialUsage.reduce((n,c) => n + c.count, 0),
      TRIAL_TO_PAID: contracts.filter(c => inWindow(c.convertedAt)).length,
      CANCELED_TRIALS: contracts.filter(c => inWindow(c.trialCanceledAt)).length,
    } };
  }) };
}
