import { Suspense } from "react";
import { MarketplaceDashboard } from "@/components/noro-data/MarketplaceDashboard";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "N0RO Data Marketplace",
  description:
    "Upload datasets, run N0RO Trust Scanner, and publish only after quality and rights approval. Live payments disabled.",
  alternates: { canonical: "https://n0ro.com/data/marketplace" },
};

export default function MarketplacePage() {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading marketplace…</p>}>
      <MarketplaceDashboard />
    </Suspense>
  );
}
