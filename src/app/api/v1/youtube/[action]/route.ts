import { handleUnifiedV1 } from "@/lib/noro-data/v1-route";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  return handleUnifiedV1(request, "youtube", action);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  return handleUnifiedV1(request, "youtube", action);
}
