import { LaunchOffer } from "@/components/noro-data/LaunchOffer";
import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import Link from "next/link";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "NORO Intelligence",
  description: "Ask a company question. Get the answer with the evidence attached. Card-required 2-day trial: 5 Ask queries, $0 today, then $39/month automatically unless canceled.",
  alternates: { canonical: "https://n0ro.com/data/intelligence" },
};

export default function IntelligencePage() {
  const showLocalCommand = process.env.NORO_AI_NATIVE_LOCAL === "1" && !process.env.FLY_APP_NAME;

  return (
    <>
    {showLocalCommand ? (
      <section className="mx-auto mt-6 max-w-6xl rounded-2xl border border-[#39334f] bg-[#171520] p-6 text-[#f4f2fb]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a890ff]">N0RO Command · Local</p>
        <h2 className="mt-2 text-xl font-semibold">Continue this work as an evidence-backed mission</h2>
        <p className="mt-2 max-w-3xl text-sm text-[#b6b2c3]">
          Use your existing N0RO account to review tenant-owned evidence, track decisions, and resume mission state.
          The local workspace does not send outreach or call external models.
        </p>
        <Link href="/data/missions" className="mt-4 inline-flex rounded-lg bg-[#a890ff] px-4 py-2 text-sm font-semibold text-[#171520]">
          Open Mission Control
        </Link>
      </section>
    ) : null}
    <LaunchOffer product="intelligence" />
    <div id="workspace" />
    <Suspense fallback={<p className="px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Intelligence…</p>}>
      <ProductWorkspace product="intelligence" />
    </Suspense>
    </>
  );
}
