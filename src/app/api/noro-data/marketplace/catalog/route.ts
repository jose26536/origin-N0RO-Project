import { NextRequest } from "next/server";
import { handleMarketplaceCatalogGet } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleMarketplaceCatalogGet(request);
}
