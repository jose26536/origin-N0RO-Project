import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO Leads",
  description: "Find prospects and turn them into conversations.",
};

export default function LeadsPage() {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Leads…</p>}>
      <ProductWorkspace product="leads" />
    </Suspense>
  );
}
