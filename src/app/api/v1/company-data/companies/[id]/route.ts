import { NextRequest } from "next/server";
import { handleCompanyDataGet } from "@/lib/noro-data/company-data/http";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  return handleCompanyDataGet(request, decodeURIComponent(id));
}
