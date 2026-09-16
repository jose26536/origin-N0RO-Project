import { NextResponse } from "next/server";
import { billingStatus } from "@/lib/noro-data/billing";
import { customerSurfaceCatalog, publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { youtubeCredentialPresent } from "@/lib/noro-data/secrets";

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
    youtube: {
      credential: youtubeCredentialPresent() ? "PRESENT" : "MISSING",
      customerProviderKeyRequired: false,
    },
    endpoints: publicLiveEndpoints().map((c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      credits: c.credits,
      status: "LIVE",
    })),
    surface: customerSurfaceCatalog(),
  });
}
