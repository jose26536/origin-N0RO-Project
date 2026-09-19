import type { Metadata } from "next";
import NavBar from "../_components/nav-bar";
import SiteFooter from "../_components/site-footer";

export const metadata: Metadata = {
  title: "Resources — NORO",
  description:
    "Tools and resources for founders building and scaling technology companies.",
};

const INVESTORLIST_HREF = "https://investorlist.com/";

export default function ResourcesPage() {
  return (
    <div className="marketing-root min-h-dvh">
      <NavBar />
      <main>
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">
              Resources
            </p>
            <h1 className="mt-3 max-w-3xl text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
              Resources
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#9b98a8]">
              Tools and resources for founders building and scaling technology
              companies.
            </p>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-[#6b7280]">
              Independent listings. These are not NORO products, partners, or
              endorsements.
            </p>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <article className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">
                  Founder tool
                </p>
                <h2 className="mt-3 text-[17px] font-semibold leading-snug text-white">
                  Investorlist
                </h2>
                <p className="mt-3 text-[14px] leading-relaxed text-[#9b98a8]">
                  Investorlist helps founders discover and research investors
                  across venture capital, angel, seed, industry and regional
                  investor lists.
                </p>
                <a
                  href={INVESTORLIST_HREF}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex text-[13px] font-semibold text-[#6ea8ff] transition-colors hover:text-white"
                >
                  Explore Investorlist →
                </a>
              </article>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
