import { LaunchOffer } from "@/components/noro-data/LaunchOffer";
import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO API",
  description: "Verified company data through one API, with evidence, provenance and confidence. Card-required 2-day trial: 100 requests, $0 today, then $59/month automatically unless canceled.",
  alternates: { canonical: "https://n0ro.com/data/api" },
};

export default function ApiPage() {
  return (
    <>
    <LaunchOffer product="api" />
    <div id="workspace" />
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO API…</p>}>
      <ProductWorkspace product="api" />
    </Suspense>
    </>
  );
}
