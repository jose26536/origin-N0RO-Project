import { NextRequest } from "next/server";
import { handleMarketplaceDownloadPost } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

/** Buyer/raw download gate — purchase required; currently always denied (payments disabled). */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMarketplaceDownloadPost(request, id);
}
