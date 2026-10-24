import { NextRequest } from "next/server";
import { handleMarketplaceApiSourcePost } from "@/lib/noro-data/marketplace/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  return handleMarketplaceApiSourcePost(request, id);
}
