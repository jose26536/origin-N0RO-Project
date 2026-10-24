import { NextRequest, NextResponse } from "next/server";
import { resolveRequestId } from "@/lib/noro-data/http";
import { getMarketplaceConfigReport } from "@/lib/noro-data/marketplace/config";

export const runtime = "nodejs";

/** Public marketplace config checklist (no secret values). */
export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const report = getMarketplaceConfigReport();
  return NextResponse.json({ ok: true, requestId, config: report });
}
