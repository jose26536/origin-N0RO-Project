import { Suspense } from "react";
import { MarketplaceDashboard } from "@/components/noro-data/MarketplaceDashboard";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "N0RO Data Marketplace",
  description:
    "Institutional data marketplace: private import, six-agent pipeline, owner quality review, and rights-gated publish.",
  alternates: { canonical: "https://n0ro.com/data/marketplace" },
};

export default function MarketplacePage() {
  return (
    <Suspense
      fallback={
        <div className="nx-mkt">
          <div className="nx-mkt__loading">Loading marketplace…</div>
        </div>
      }
    >
      <MarketplaceDashboard />
    </Suspense>
  );
}
