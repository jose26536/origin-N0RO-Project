import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/n0ro/SiteHeader";
import { SiteFooter } from "@/components/n0ro/SiteFooter";

export const metadata: Metadata = {
  title: "Resources — N0RO",
  description: "Tools and resources for founders building and scaling technology companies.",
};

const INVESTORLIST_HREF = "https://investorlist.com/";

export default function ResourcesPage() {
  return (
    <div className="n-app min-h-dvh bg-[var(--ink-0)]">
      <SiteHeader />
      <main className="n-container py-20 sm:py-28">
        <p className="n-eyebrow">Resources</p>
        <h1 className="n-h1 mt-4 max-w-3xl">Founder resources</h1>
        <p className="n-lede mt-5 max-w-2xl">Tools and resources for founders building and scaling technology companies.</p>
        <p className="n-small mt-3 max-w-2xl">Independent listings. These are not N0RO products, partners, or endorsements.</p>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <article className="n-card flex flex-col p-6">
            <p className="n-eyebrow">Founder tool</p>
            <h2 className="mt-4 text-[17px] font-semibold">Investorlist</h2>
            <p className="mt-2 flex-1 text-[14px] leading-relaxed text-[var(--fg-3)]">
              Investorlist helps founders discover and research investors across venture capital, angel, seed, industry and regional investor lists.
            </p>
            <a href={INVESTORLIST_HREF} target="_blank" rel="noopener noreferrer" className="n-link mt-6 inline-flex items-center gap-1 text-[13.5px] font-medium">
              Explore Investorlist <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
