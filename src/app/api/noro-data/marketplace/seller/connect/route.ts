import { handleMarketplaceSellerConnectPost } from "@/lib/noro-data/marketplace/http";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Stripe Connect Express onboarding prep (test mode). Never enables live payouts. */
export async function POST(request: NextRequest) {
  return handleMarketplaceSellerConnectPost(request);
}
