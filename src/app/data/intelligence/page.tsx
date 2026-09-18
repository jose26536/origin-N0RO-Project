import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO Intelligence",
  description: "Ask, research and monitor companies and markets.",
};

export default function IntelligencePage() {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Intelligence…</p>}>
      <ProductWorkspace product="intelligence" />
    </Suspense>
  );
}
