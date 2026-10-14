import { NextRequest } from "next/server";
import { serveIntel } from "@/lib/noro-data/intelligence-http";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return serveIntel(request, "enrichment");
}
