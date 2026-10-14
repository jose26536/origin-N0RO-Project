import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { isRealLaunchAccount } from "@/lib/noro-data/launch-traffic";
import { isLaunchProduct, LIVE_LAUNCH_CATALOG } from "@/lib/noro-data/launch-catalog";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";
import { billingOriginAllowed } from "@/lib/noro-data/billing-origin";
import { countLaunchEvent } from "@/lib/noro-data/launch-funnel";
import { NextRequest, NextResponse } from "next/server";
import { readAccountId } from "@/lib/noro-data/console-session";
import {
  billingStatus,
  createLaunchCheckout,
  createCreditCheckout,
} from "@/lib/noro-data/billing";
import { getStore } from "@/lib/noro-data/store";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ ok: true, billing: billingStatus(), trial_period_days: 2, payment_method_collection: "always", products: Object.fromEntries(Object.entries(LIVE_LAUNCH_CATALOG).map(([id, value]) => [id, { priceId: value.priceId, monthlyUsd: LAUNCH_OFFERS[id as keyof typeof LAUNCH_OFFERS].monthlyUsd }])) });
}

export async function POST(request: NextRequest) {
  if (!billingOriginAllowed(request)) return NextResponse.json({ ok: false, code: "origin_denied" }, { status: 403 });
  const accountId = await readAccountId();
  const store = getStore();
  if (!accountId || !(await store.getAccount(accountId))) {
    return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    packId?: string;
    planId?: string;
    product?: string;
    productId?: string;
    returnTo?: string;
  };
  if (body.product && body.productId && body.product !== body.productId) return NextResponse.json({ ok: false, code: "unknown_product" }, { status: 400 });
  body.product ??= body.productId;
  if (body.product && isLaunchProduct(body.product)) {
    let result;
    try { result = await createLaunchCheckout({ accountId, origin: request.nextUrl.origin, product: body.product, returnTo: body.returnTo }); }
    catch (error) { const code = error instanceof Error && ["trial_already_used", "billing_subscription_exists"].includes(error.message) ? error.message : "checkout_unavailable"; return NextResponse.json({ ok: false, code }, { status: 409 }); }
    if (result.ok && !("alreadyEntitled" in result && result.alreadyEntitled) && billingStatus().mode === "live") {
      await countLaunchEvent("TRIAL_CHECKOUT_STARTS", request.headers.get("x-noro-proof") === "1" || !isRealLaunchAccount((await store.getAccount(accountId))!));
      await observeBehavior(request, "checkout_start", body.product, "trial", accountId);
    }
    return NextResponse.json(result, { status: result.ok ? 200 : 503 });
  }
  if (body.product || body.planId) return NextResponse.json({ ok: false, code: "unknown_product" }, { status: 400 });
  const result = await createCreditCheckout({
    accountId,
    packId: String(body.packId ?? "pack_10k"),
    origin: request.nextUrl.origin,
  });
  const status =
    result.ok ? 200 : result.code === "stripe_unconfigured" || result.code === "live_key_refused" || result.code === "live_checkout_disabled"
      ? 503
      : 400;
  return NextResponse.json(result, { status });
}
