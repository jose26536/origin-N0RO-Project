import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO API",
  description: "One API for company data, history, signals, enrichment and intelligence.",
};

export default function ApiPage() {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO API…</p>}>
      <ProductWorkspace product="api" />
    </Suspense>
  );
}
