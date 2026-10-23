import { NextRequest, NextResponse } from "next/server";
import { resolveRequestId } from "@/lib/noro-data/http";
import { getMarketplaceRepository } from "@/lib/noro-data/marketplace/repository";
import { handleMarketplaceStripeWebhook } from "@/lib/noro-data/marketplace/webhook";

export const runtime = "nodejs";

/**
 * Stripe webhook for marketplace test checkout.
 * Always rejects live events. Does not enable purchases by itself.
 */
export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const raw = await request.text();
  const signature = request.headers.get("stripe-signature");
  try {
    const result = await handleMarketplaceStripeWebhook(raw, signature, {
      repo: getMarketplaceRepository(),
    });
    if (!result.ok) {
      const status =
        result.code === "invalid_signature" || result.code === "timestamp_outside_tolerance"
          ? 400
          : result.code === "webhook_unconfigured" ||
              result.code === "purchase_disabled" ||
              result.code === "marketplace_live_key_refused"
            ? 503
            : result.code === "live_events_rejected" || result.code === "stripe_test_required"
              ? 400
              : 400;
      return NextResponse.json(
        { requestId, ok: false, code: result.code, message: result.message },
        { status },
      );
    }
    return NextResponse.json({ requestId, ...result });
  } catch {
    return NextResponse.json(
      { ok: false, requestId, code: "marketplace_webhook_failed" },
      { status: 503 },
    );
  }
}
