import { NextResponse } from "next/server";
import { CAPABILITIES, customerSurfaceCatalog, publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { PRICING_POLICY } from "@/lib/noro-data/pricing";
import { buildSourceRegistry, deferredSources, liveSources, metaStatus } from "@/lib/noro-data/source-registry";
import { youtubeCredentialPresent } from "@/lib/noro-data/secrets";

export const runtime = "nodejs";

export async function GET() {
  const registry = buildSourceRegistry();
  return NextResponse.json({
    ok: true,
    product: "NORO Data",
    positioning: "One key. Multiple sources. Normalized data.",
    auth: "Authorization: Bearer noro_…",
    pricing: {
      creditValueUsd: PRICING_POLICY.creditValueUsd,
      marginFloorPct: PRICING_POLICY.marginFloorPct,
      kind: PRICING_POLICY.kind,
      note: PRICING_POLICY.note,
      packs: PRICING_POLICY.volumeDiscounts,
      enterprise: PRICING_POLICY.enterprise,
      liveMoney: false,
    },
    youtube: {
      credential: youtubeCredentialPresent() ? "PRESENT" : "MISSING",
      customerProviderKeyRequired: false,
    },
    meta: metaStatus(),
    live: liveSources().map((r) => ({ source: r.source, endpoint: r.endpoint, availability: r.availability })),
    deferred: deferredSources().map((r) => ({ source: r.source, endpoint: r.endpoint, availability: r.availability, notes: r.notes })),
    endpoints: publicLiveEndpoints().map((c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      alias:
        c.id === "search.multi"
          ? "/api/v1/search"
          : c.id === "content.search"
            ? "/api/v1/content/search"
            : `/api/v1/${c.category}/${c.action}`,
      credits: c.credits,
      rateLimitPerMinute: c.rateLimitPerMinute,
      status: "LIVE",
    })),
    surface: customerSurfaceCatalog(),
    registry,
    capabilities: CAPABILITIES.map((c) => ({
      id: c.id,
      state: c.state,
      credits: c.credits,
      legal: c.legal,
    })),
  });
}
