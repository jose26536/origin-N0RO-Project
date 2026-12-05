import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import Link from "next/link";
import { Suspense } from "react";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "N0RO Intelligence",
  description: "Ask a company question. Get the answer with the evidence attached. Card-required 2-day trial: 5 Ask queries, $0 today, then $39/month automatically unless canceled.",
  alternates: { canonical: "https://n0ro.com/data/intelligence" },
};

export default function IntelligencePage() {
  const showLocalCommand = process.env.NORO_AI_NATIVE_LOCAL === "1" && !process.env.FLY_APP_NAME;

  return (
    <>
    {showLocalCommand ? (
      <section className="mx-auto mt-6 w-full max-w-[1320px] px-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)] p-5">
          <div className="max-w-3xl">
            <p className="n-eyebrow">N0RO Command · Local</p>
            <p className="mt-2 text-[15px] font-semibold">Continue this work as an evidence-backed mission</p>
            <p className="mt-1 text-[13px] text-[var(--fg-3)]">Use your existing N0RO account to review tenant-owned evidence, track decisions and resume mission state. The local workspace does not send outreach or call external models.</p>
          </div>
          <Link href="/data/missions" className="n-btn n-btn--secondary n-btn--sm">Open Mission Control</Link>
        </div>
      </section>
    ) : null}
    
    <Suspense fallback={<p className="px-8 py-16 text-[13px] text-[var(--fg-3)]">Loading N0RO Intelligence…</p>}>
      <ProductWorkspace product="intelligence" />
    </Suspense>
    </>
  );
}
