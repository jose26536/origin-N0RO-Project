import { NextRequest } from "next/server";
import { handleMarketplaceAdminQueueGet } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleMarketplaceAdminQueueGet(request);
}
