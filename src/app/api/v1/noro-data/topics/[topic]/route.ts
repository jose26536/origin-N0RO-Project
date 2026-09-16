import { NextRequest } from "next/server";
import { serveIntel } from "@/lib/noro-data/intelligence-http";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ topic: string }> },
) {
  const { topic } = await context.params;
  return serveIntel(request, "topics", topic);
}
