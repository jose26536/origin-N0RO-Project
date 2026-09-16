import { NextRequest, NextResponse } from "next/server";
import { handleStripeWebhook } from "@/lib/noro-data/billing";

export const runtime = "nodejs";

/** Existing Stripe Dashboard endpoint. Same verifier as /api/noro-data/billing/webhook. */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  const signature = request.headers.get("stripe-signature");
  try {
    const result = await handleStripeWebhook(raw, signature);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch {
    return NextResponse.json({ ok: false, code: "invalid_signature" }, { status: 400 });
  }
}
