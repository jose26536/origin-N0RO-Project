import { handleUnifiedV1 } from "@/lib/noro-data/v1-route";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return handleUnifiedV1(request, "content", "search");
}

export async function GET(request: NextRequest) {
  return handleUnifiedV1(request, "content", "search");
}
