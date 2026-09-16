import { NextResponse } from "next/server";
import { billingStatus } from "@/lib/noro-data/billing";
import { publicLiveEndpoints } from "@/lib/noro-data/catalog";

export const runtime = "nodejs";

export async function GET() {
  const billing = billingStatus();
  return NextResponse.json({
    ok: true,
    product: "noro-data",
    mode: "developer-grant",
    auth: "Authorization: Bearer noro_…",
    billing: {
      mode: billing.mode,
      configured: billing.configured,
      live: false,
      blocked: billing.blocked,
    },
    endpoints: publicLiveEndpoints().map((c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      credits: c.credits,
    })),
  });
}
