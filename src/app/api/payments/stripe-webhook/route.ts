import { observeCheckoutCompletion } from "@/lib/noro-data/behavior-request";
import { NextRequest, NextResponse } from "next/server";
import { handleStripeWebhook } from "@/lib/noro-data/billing";

export const runtime = "nodejs";

/** Existing Stripe Dashboard endpoint. Same verifier as /api/noro-data/billing/webhook. */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  const signature = request.headers.get("stripe-signature");
  try {
    const result = await handleStripeWebhook(raw, signature);
    await observeCheckoutCompletion(raw, result);
    return NextResponse.json(result, { status: result.ok ? 200 : result.code === "webhook_unconfigured" || result.code === "stripe_unconfigured" ? 503 : 400 });
  } catch {
    return NextResponse.json({ ok: false, code: "billing_processing_failed" }, { status: 503 });
  }
}
