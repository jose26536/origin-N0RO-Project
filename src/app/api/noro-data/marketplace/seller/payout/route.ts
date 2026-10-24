import { handleMarketplaceSellerPayoutPost } from "@/lib/noro-data/marketplace/http";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Seller payout attempt — disabled by default; never invents success. */
export async function POST(request: NextRequest) {
  return handleMarketplaceSellerPayoutPost(request);
}
