import { NextRequest } from "next/server";
import { handleMarketplaceProductPut } from "@/lib/noro-data/marketplace/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  return handleMarketplaceProductPut(request, id);
}
