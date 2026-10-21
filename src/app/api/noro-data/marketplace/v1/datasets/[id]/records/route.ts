import { NextRequest } from "next/server";
import { handleMarketplaceRecordsGet } from "@/lib/noro-data/marketplace/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  return handleMarketplaceRecordsGet(request, id);
}
