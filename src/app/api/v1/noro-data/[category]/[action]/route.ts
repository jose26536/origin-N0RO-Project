import { NextRequest } from "next/server";
import { handleUnifiedV1 } from "@/lib/noro-data/v1-route";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ category: string; action: string }> },
) {
  const { category, action } = await context.params;
  return handleUnifiedV1(request, category, action);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ category: string; action: string }> },
) {
  const { category, action } = await context.params;
  return handleUnifiedV1(request, category, action);
}
