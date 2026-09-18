import { NextResponse } from "next/server";
import { billingStatus } from "@/lib/noro-data/billing";
import { customerSurfaceCatalog, publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { getCostEngine } from "@/lib/noro-data/cost-engine";
import { apolloCredentialPresent, coresignalCredentialPresent, youtubeCredentialPresent } from "@/lib/noro-data/secrets";
import { buildSourceRegistry, liveSources, metaStatus } from "@/lib/noro-data/source-registry";

export const runtime = "nodejs";

export async function GET() {
  const billing = billingStatus();
  const { ensureOwnedCorpusReady } = await import("@/lib/noro-data/owned-network/persist");
  await ensureOwnedCorpusReady();
  return NextResponse.json({
    ok: true,
    product: "noro-data",
    mode: "developer-grant",
    auth: "Authorization: Bearer noro_…",
    positioning: "One key. Multiple sources. Normalized data.",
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
    apollo: {
      credential: apolloCredentialPresent() ? "PRESENT" : "MISSING",
      customerProviderKeyRequired: false,
    },
    coresignal: {
      credential: coresignalCredentialPresent() ? "PRESENT" : "MISSING",
      customerProviderKeyRequired: false,
    },
    ownedCorpus: (await import("@/lib/noro-data/owned-network/corpus")).getOwnedCorpus().report(),
    ownedIngest: (await import("@/lib/noro-data/owned-network/ingest-runtime")).ingestSnapshot(),
    apolloPlan: (await import("@/lib/noro-data/providers/apollo")).apolloPlanSnapshot(),
    costEngine: getCostEngine().snapshot(),
    meta: metaStatus(),
    liveSources: liveSources().map((r) => r.endpoint),
    endpoints: publicLiveEndpoints().map((c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      credits: c.credits,
      status: "LIVE",
    })),
    surface: customerSurfaceCatalog(),
    registry: buildSourceRegistry().map((r) => ({
      source: r.source,
      endpoint: r.endpoint,
      availability: r.availability,
      credentialStatus: r.credentialStatus,
    })),
  });
}
