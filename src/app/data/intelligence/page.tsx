import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Intelligence — AI Research Command",
  description: "Ask the graph. Grounded answers with sources — never invented rows.",
};

export default function IntelligencePage() {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Intelligence…</p>}>
      <ProductWorkspace product="intelligence" />
    </Suspense>
  );
}
