import { NextRequest } from "next/server";
import { handleMarketplaceTestCheckoutComplete } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

/** Non-production only — completes PENDING_PAYMENT intents without Stripe. */
export async function POST(request: NextRequest) {
  return handleMarketplaceTestCheckoutComplete(request);
}
