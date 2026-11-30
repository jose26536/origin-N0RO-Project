import { observedResponse } from "@/lib/noro-data/observability-flow";
import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { isRealLaunchAccount } from "@/lib/noro-data/launch-traffic";
import { countLaunchEvent, countTrialUsage } from "@/lib/noro-data/launch-funnel";
import { consumeLaunchQuota, launchQuotaContext, launchUsage } from "@/lib/noro-data/launch-quota";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { readAccountId } from "@/lib/noro-data/console-session";
import { getStore } from "@/lib/noro-data/store";
import { runVerify } from "@/lib/noro-data/verify";
export const runtime = "nodejs";
function requestIdOf(request: NextRequest) { return request.headers.get("x-request-id")?.slice(0,64) || randomUUID(); }

export async function GET(request: NextRequest) {
  const accountId = await readAccountId();
  const usage = accountId ? await launchUsage(getStore(), accountId, "verify") : { used: 0, remaining: 0, limit: 0, period: "locked" };
  const quota = { ...usage, kind: usage.period === "month" ? "paid" : usage.period, paywall: usage.remaining === 0 };
  return NextResponse.json({ ok: true, requestId: requestIdOf(request), entitlement: quota, quota, product: "NORO Verify", priceMonthlyUsd: 39, paidChecks: 50 });
}

export async function POST(request: NextRequest) {
  const response = await observedResponse("product", () => postVerify(request), (event, id, metadata) => observeBehavior(request, event, "verify", "verify", id, metadata), body => body.kind !== "ambiguous");
  if (response.ok) {
    const data = await response.clone().json().catch(() => ({}));
    if (data.ok) { await observeBehavior(request, "verify_run", "verify", "verify"); await observeBehavior(request, "activation", "verify", "verify"); }
  }
  return response;
}
async function postVerify(request: NextRequest) {
  const requestId = requestIdOf(request);
  const accountId = await readAccountId();
  const store = getStore();
  const account = accountId ? await store.getAccount(accountId) : undefined;
  if (!accountId || !account) return NextResponse.json({ ok: false, code: "paywall", message: "Sign in and start a card-required trial before verifying a company.", requestId }, { status: 402 });
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  const lei = typeof body?.lei === "string" ? body.lei.trim() : "";
  const companyNumber = typeof body?.companyNumber === "string" ? body.companyNumber.trim() : "";
  const country = typeof body?.country === "string" ? body.country.trim() : "";
  const registry = typeof body?.registry === "string" ? body.registry.trim() : "";
  if ((!query && !lei && !companyNumber) || query.length > 200 || lei.length > 32 || companyNumber.length > 64) return NextResponse.json({ ok: false, code: "invalid_query", message: "Provide a company name, LEI, or saved company number.", requestId }, { status: 400 });
  const context = await launchQuotaContext(accountId, "verify");
  if (!await consumeLaunchQuota(store, accountId, "verify")) return NextResponse.json({ ok: false, code: "paywall", message: "Start a Verify trial or manage your subscription. The current allowance is unavailable or exhausted.", quota: { remaining: 0, paywall: true }, requestId }, { status: 402 });
  const started = Date.now();
  let result;
  try { result = await runVerify({ query: query || undefined, lei: lei || undefined, companyNumber: companyNumber || undefined, country: country || undefined, registry: registry || undefined }); }
  catch { await store.adjustQuota(context.bucket, -1, context.limit); return NextResponse.json({ ok: false, code: "upstream_failure", message: "Verification unavailable. Your allowance was restored.", requestId }, { status: 502 }); }
  if (!result.ok || result.kind === "ambiguous") await store.adjustQuota(context.bucket, -1, context.limit);
  const usage = await launchUsage(store, accountId, "verify");
  const quota = { ...usage, kind: usage.period === "month" ? "paid" : usage.period, paywall: usage.remaining === 0 };
  if (!result.ok) return NextResponse.json({ ok: false, code: result.code, message: result.message, savedCompany: result.savedCompany, ukCandidates: result.ukCandidates, quota, requestId }, { status: result.code === "not_found" ? 404 : result.code === "ambiguous_company" ? 409 : 502 });
  if (result.kind === "ambiguous") return NextResponse.json({ ...result, quota, requestId });
  const excluded = request.headers.get("x-noro-proof") === "1" || !isRealLaunchAccount(account) || request.cookies.has("noro_op") || request.cookies.get("noro_internal")?.value === "1";
  await countLaunchEvent("VERIFY_RUNS", excluded);
  if (!excluded) {
    await countTrialUsage(accountId, "verify", 1);
    await store.recordUsage({ accountId, keyId: "launch", endpoint: "VERIFY_RUNS", provider: "verify", credits: 0, cogsUsd: 0, latencyMs: Date.now() - started, cacheHit: Boolean(result.cacheHit), status: "ok" });
  }
  return NextResponse.json({ ...result, quota, requestId });
}
