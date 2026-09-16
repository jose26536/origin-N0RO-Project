import { NextRequest } from "next/server";
import { handleUnifiedV1 } from "@/lib/noro-data/v1-route";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleUnifiedV1(request, "companies", "search");
}

export async function POST(request: NextRequest) {
  return handleUnifiedV1(request, "companies", "search");
}
