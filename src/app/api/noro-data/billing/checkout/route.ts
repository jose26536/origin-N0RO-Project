import { NextRequest, NextResponse } from "next/server";
import { readAccountId } from "@/lib/noro-data/console-session";
import {
  billingStatus,
  createCreditCheckout,
  createIntelligenceCheckout,
  createVerifyCheckout,
} from "@/lib/noro-data/billing";
import { getStore } from "@/lib/noro-data/store";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ ok: true, billing: billingStatus() });
}

export async function POST(request: NextRequest) {
  const accountId = await readAccountId();
  const store = getStore();
  if (!accountId || !(await store.getAccount(accountId))) {
    return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    packId?: string;
    planId?: string;
    product?: string;
  };
  if (body.product === "verify") {
    const result = await createVerifyCheckout({
      accountId,
      origin: request.nextUrl.origin,
    });
    const status =
      result.ok ? 200 : result.code === "stripe_unconfigured" || result.code === "live_checkout_disabled" || result.code === "live_key_refused"
        ? 503
        : 400;
    return NextResponse.json(result, { status });
  }
  if (body.product === "intelligence" || body.planId) {
    const result = await createIntelligenceCheckout({
      accountId,
      planId: String(body.planId ?? "pro"),
      origin: request.nextUrl.origin,
    });
    const status =
      result.ok ? 200 : result.code === "stripe_unconfigured" || result.code === "live_key_refused" || result.code === "live_checkout_disabled"
        ? 503
        : 400;
    return NextResponse.json(result, { status });
  }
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
