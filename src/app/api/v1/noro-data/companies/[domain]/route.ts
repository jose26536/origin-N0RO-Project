import { NextRequest } from "next/server";
import { serveIntel } from "@/lib/noro-data/intelligence-http";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ domain: string }> },
) {
  const { domain } = await context.params;
  return serveIntel(request, "companies", domain);
}
