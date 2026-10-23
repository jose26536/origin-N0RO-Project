import { NextRequest, NextResponse } from "next/server";
import { resolveRequestId } from "@/lib/noro-data/http";
import { getMarketplaceHealth } from "@/lib/noro-data/marketplace/health";

export const runtime = "nodejs";

/** Public marketplace health (no secrets, no paths with private data). */
export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const health = getMarketplaceHealth();
  return NextResponse.json(
    {
      ok: health.ok,
      requestId,
      marketplace: {
        purchasesEnabled: health.purchasesEnabled,
        purchaseMode: health.purchaseMode,
        sellerUploadsOpen: health.sellerUploadsOpen,
        durableStore: health.durableStore,
        storageRootConfigured: health.storageRootConfigured,
        storageRootExists: health.storageRootExists,
        webhookSecretConfigured: health.webhookSecretConfigured,
        stripeTestKeyConfigured: health.stripeTestKeyConfigured,
        stripeTestKeyBlocker: health.stripeTestKeyBlocker,
        connectPayoutsEnabled: health.connectPayoutsEnabled,
        readyForStripeTestCheckout: health.readyForStripeTestCheckout,
        missingExternalActions: health.missingExternalActions,
        productionRuntime: health.productionRuntime,
        blockers: health.blockers,
      },
    },
    { status: health.ok ? 200 : 503 },
  );
}
