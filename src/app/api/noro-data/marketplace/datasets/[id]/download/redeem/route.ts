import { NextRequest } from "next/server";
import { handleMarketplaceDownloadRedeemPost } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMarketplaceDownloadRedeemPost(request, id);
}
