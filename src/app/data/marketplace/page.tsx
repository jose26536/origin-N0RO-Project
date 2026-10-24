import { Suspense } from "react";
import { MarketplaceReferenceApp } from "@/components/noro-data/marketplace/MarketplaceReferenceApp";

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
        <div className="mp-ref flex min-h-dvh items-center justify-center">
          <p className="text-sm text-slate-500">Loading marketplace…</p>
        </div>
      }
    >
      <MarketplaceReferenceApp />
    </Suspense>
  );
}
