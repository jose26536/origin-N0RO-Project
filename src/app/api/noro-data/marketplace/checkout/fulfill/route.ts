import { NextRequest } from "next/server";
import { handleMarketplaceFulfillmentPost } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

/** Operator-only fulfillment adapter used by verified webhook processors / tests. */
export async function POST(request: NextRequest) {
  return handleMarketplaceFulfillmentPost(request);
}
