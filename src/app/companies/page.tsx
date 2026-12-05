import Link from "next/link";
import { ArrowRight } from "lucide-react";
import profile from "@/lib/noro-data/verify/example-profile.json";
import { SiteHeader } from "@/components/n0ro/SiteHeader";
import { SiteFooter } from "@/components/n0ro/SiteFooter";
import { StatusBadge } from "@/components/n0ro/brand";

export const metadata = { title: "Company evidence examples | N0RO", description: "Inspect a dated company identity record with official sources and uncertainty clearly marked.", alternates: { canonical: "https://n0ro.com/companies" } };

export default function Companies() {
  return (
    <div className="min-h-dvh bg-[var(--ink-1)]">
      <SiteHeader />
      <main className="n-container py-16 sm:py-24">
        <p className="n-eyebrow">Company examples</p>
        <h1 className="n-h1 mt-3 max-w-2xl">See the evidence behind a company</h1>
        <p className="n-lede mt-4 max-w-2xl">Public examples from official company registries. These are dated snapshots, not live monitoring.</p>
        <Link href="/companies/nvidia" className="n-card n-card--interactive group mt-10 flex flex-wrap items-center gap-5 p-6">
          <span className="grid h-12 w-12 place-items-center rounded-xl border border-[#2BD982]/30 bg-[#2BD982]/10 text-[14px] font-semibold text-[#2BD982]">NV</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">NVIDIA Corporation</span>
            <span className="n-mono mt-1 block text-[11.5px] text-[var(--fg-3)]">LEI {profile.fields.lei.value} · retrieved {profile.retrievedAt.slice(0, 10)}</span>
          </span>
          <StatusBadge status={profile.verificationStatus} />
          <ArrowRight className="h-4 w-4 text-[var(--fg-3)] transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/verify" className="n-link mt-8 inline-flex items-center gap-1.5 text-[13.5px]">Verify your own company <ArrowRight className="h-3.5 w-3.5" /></Link>
      </main>
      <SiteFooter />
    </div>
  );
}
