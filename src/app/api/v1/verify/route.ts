import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { launchUsage, consumeLaunchQuota } from "@/lib/noro-data/launch-quota";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { logRequest } from "@/lib/obs/log";
import { readAccountId } from "@/lib/noro-data/console-session";
import { getStore } from "@/lib/noro-data/store";
import {
  consumeQuota,
  quotaCookieHeader,
  quotaCookieName,
  quotaStateFromCookie,
  runVerify,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify";

export const runtime = "nodejs";

function readCookie(request: NextRequest): string | undefined {
  return request.cookies.get(quotaCookieName())?.value;
}

function requestIdOf(request: NextRequest): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  return incoming && incoming.length <= 64 ? incoming : randomUUID();
}

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set("x-request-id", requestId);
  return res;
}

function logVerify(input: {
  requestId: string;
  action: string;
  durationMs: number;
  error?: unknown;
}) {
  logRequest({
    requestId: input.requestId,
    method: "POST",
    path: "/api/v1/verify",
    action: input.action,
    durationMs: input.durationMs,
    error: input.error,
  });
}

export async function GET(request: NextRequest) {
  const requestId = requestIdOf(request);
  const quota = quotaStateFromCookie(readCookie(request));
  const accountId = await readAccountId();
  const account = accountId ? await getStore().getAccount(accountId) : undefined;
  const launch = accountId ? await launchUsage(getStore(), accountId, "verify") : null;
  const paid = (launch?.remaining ?? 0) > 0 ||
    account?.verifyPaid === true &&
    account.verifyChecksRemaining > 0 &&
    (!account.verifyPeriodEnd || Date.parse(account.verifyPeriodEnd) >= Date.now());
  const res = NextResponse.json({
    ok: true,
    requestId,
    product: "NORO Verify",
    priceMonthlyUsd: VERIFY_PAID_MONTHLY_USD,
    paidChecks: VERIFY_PAID_CHECKS,
    freeLimit: quota.limit,
    entitlement: paid
      ? {
          kind: "paid",
          remaining: launch && launch.limit > 0 ? launch.remaining : account!.verifyChecksRemaining,
          periodEnd: account!.verifyPeriodEnd,
        }
      : {
          kind: "free",
          used: quota.used,
          remaining: quota.remaining,
          paywall: quota.paywall,
        },
    quota: {
      used: quota.used,
      remaining: quota.remaining,
      paywall: quota.paywall,
    },
  });
  res.headers.append("Set-Cookie", quotaCookieHeader(quota));
  return withRequestId(res, requestId);
}

export async function POST(request: NextRequest) {
  const response = await postVerify(request);
  if (response.ok) {
    const data = await response.clone().json().catch(() => ({}));
    if (data.ok) { await observeBehavior(request, "verify_run", "verify", "verify"); await observeBehavior(request, "activation", "verify", "verify"); }
  }
  return response;
}
async function postVerify(request: NextRequest) {
  const requestId = requestIdOf(request);
  const started = Date.now();
  let body: { query?: string; lei?: string } = {};
  try {
    body = (await request.json()) as { query?: string; lei?: string };
  } catch {
    logVerify({ requestId, action: "verify.invalid_json", durationMs: Date.now() - started });
    return withRequestId(
      NextResponse.json(
        { ok: false, code: "invalid_json", message: "JSON body required.", requestId },
        { status: 400 },
      ),
      requestId,
    );
  }

  const before = quotaStateFromCookie(readCookie(request));
  const accountId = await readAccountId();
  const store = getStore();
  const account = accountId ? await store.getAccount(accountId) : undefined;
  const launch = accountId ? await launchUsage(store, accountId, "verify") : null;
  const paidEligible = (launch?.remaining ?? 0) > 0 ||
    account?.verifyPaid === true &&
    (!account.verifyPeriodEnd || Date.parse(account.verifyPeriodEnd) >= Date.now()) &&
    account.verifyChecksRemaining > 0;

  if (!paidEligible && before.paywall) {
    logVerify({ requestId, action: "verify.paywall", durationMs: Date.now() - started });
    const res = NextResponse.json(
      {
        ok: false,
        code: "paywall",
        message: `You've used your ${before.limit} free company checks. NORO Verify is $${VERIFY_PAID_MONTHLY_USD}/mo for ${VERIFY_PAID_CHECKS} checks.`,
        quota: { used: before.used, remaining: 0, paywall: true },
        priceMonthlyUsd: VERIFY_PAID_MONTHLY_USD,
        checkoutProduct: "verify",
        requestId,
      },
      { status: 402 },
    );
    res.headers.append("Set-Cookie", quotaCookieHeader(before));
    return withRequestId(res, requestId);
  }

  const query = typeof body.query === "string" ? body.query.trim() : "";
  const lei = typeof body.lei === "string" ? body.lei.trim() : "";
  if (!query && !lei) {
    logVerify({ requestId, action: "verify.invalid_query", durationMs: Date.now() - started });
    return withRequestId(
      NextResponse.json(
        { ok: false, code: "invalid_query", message: "Provide a company name or LEI.", requestId },
        { status: 400 },
      ),
      requestId,
    );
  }
  if (query.length > 200 || lei.length > 32) {
    logVerify({ requestId, action: "verify.invalid_query", durationMs: Date.now() - started });
    return withRequestId(
      NextResponse.json(
        { ok: false, code: "invalid_query", message: "Query too long.", requestId },
        { status: 400 },
      ),
      requestId,
    );
  }

  const result = await runVerify({ query: query || undefined, lei: lei || undefined });

  let quotaPayload: Record<string, unknown>;
  let setCookie = true;
  let after = before;

  if (result.ok && paidEligible && accountId) {
    const admitted = launch && launch.limit > 0 ? await consumeLaunchQuota(store, accountId, "verify") : null;
    const consumed = admitted === null ? await store.consumeVerifyCheck(accountId) : admitted ? { ok: true as const, remaining: (await launchUsage(store, accountId, "verify")).remaining } : { ok: false as const, code: "quota_exhausted" };
    if (!consumed.ok) {
      logVerify({ requestId, action: `verify.paid_${consumed.code}`, durationMs: Date.now() - started });
      return withRequestId(
        NextResponse.json(
          {
            ok: false,
            code: consumed.code,
            message: "Paid Verify quota exhausted for this billing period.",
            priceMonthlyUsd: VERIFY_PAID_MONTHLY_USD,
            requestId,
          },
          { status: 402 },
        ),
        requestId,
      );
    }
    quotaPayload = {
      kind: "paid",
      used: 0,
      remaining: consumed.remaining,
      paywall: false,
    };
    setCookie = false;
  } else {
    after = result.ok ? consumeQuota(before) : before;
    quotaPayload = {
      kind: "free",
      used: after.used,
      remaining: after.remaining,
      paywall: after.paywall,
    };
  }

  if (!result.ok) {
    logVerify({
      requestId,
      action: `verify.${result.code}`,
      durationMs: Date.now() - started,
    });
    const res = NextResponse.json(
      {
        ok: false,
        code: result.code,
        message: result.message,
        quota: quotaPayload,
        requestId,
      },
      {
        status:
          result.code === "not_found"
            ? 404
            : result.code === "invalid_lei" || result.code === "invalid_query"
              ? 400
              : 502,
      },
    );
    if (setCookie) res.headers.append("Set-Cookie", quotaCookieHeader(after));
    return withRequestId(res, requestId);
  }

  if (result.kind === "ambiguous") {
    logVerify({
      requestId,
      action: result.cacheHit ? "verify.ambiguous_cached" : "verify.ambiguous",
      durationMs: Date.now() - started,
    });
    const res = NextResponse.json({
      ok: true,
      kind: "ambiguous",
      query: result.query,
      candidates: result.candidates,
      retrievedAt: result.retrievedAt,
      note: "Several GLEIF records match. Pick one to open the verified profile — NORO will not guess.",
      quota: quotaPayload,
      requestId,
      cacheHit: Boolean(result.cacheHit),
    });
    if (setCookie) res.headers.append("Set-Cookie", quotaCookieHeader(after));
    return withRequestId(res, requestId);
  }

  logVerify({
    requestId,
    action: result.cacheHit ? "verify.profile_cached" : "verify.profile",
    durationMs: Date.now() - started,
  });
  const res = NextResponse.json({
    ok: true,
    kind: "profile",
    profile: result.profile,
    quota: quotaPayload,
    priceMonthlyUsd: VERIFY_PAID_MONTHLY_USD,
    requestId,
    cacheHit: Boolean(result.cacheHit),
  });
  if (setCookie) res.headers.append("Set-Cookie", quotaCookieHeader(after));
  return withRequestId(res, requestId);
}
