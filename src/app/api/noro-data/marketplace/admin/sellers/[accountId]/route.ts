import { NextRequest } from "next/server";
import { handleMarketplaceAdminSellerPost } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ accountId: string }> },
) {
  const { accountId } = await context.params;
  return handleMarketplaceAdminSellerPost(request, accountId);
}
