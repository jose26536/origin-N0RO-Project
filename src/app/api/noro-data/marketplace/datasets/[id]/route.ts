import { NextRequest } from "next/server";
import { handleMarketplaceDatasetGet } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMarketplaceDatasetGet(request, id);
}
