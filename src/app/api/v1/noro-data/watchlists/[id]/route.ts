import { NextRequest } from "next/server";
import { serveIntel } from "@/lib/noro-data/intelligence-http";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return serveIntel(request, "watchlists", id);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return serveIntel(request, "watchlists", id);
}
