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
    
    <Suspense fallback={<p className="px-8 py-16 text-[13px] text-[var(--fg-3)]">Loading NORO API…</p>}>
      <ProductWorkspace product="api" />
    </Suspense>
    </>
  );
}
