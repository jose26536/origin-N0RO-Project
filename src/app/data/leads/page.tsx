import { LaunchOffer } from "@/components/noro-data/LaunchOffer";
import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO Leads",
  description: "Find companies that match your ICP and see exactly why they qualify. Card-required 2-day trial: 10 qualified companies, $0 today, then $39/month automatically unless canceled.",
  alternates: { canonical: "https://n0ro.com/data/leads" },
};

export default function LeadsPage() {
  return (
    <>
    <LaunchOffer product="leads" />
    <div id="workspace" />
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Leads…</p>}>
      <ProductWorkspace product="leads" />
    </Suspense>
    </>
  );
}
