import Link from "next/link";
import { APP_ENTRY, CTA_BLOCK, DEMO_HREF } from "@/lib/marketing/pipeline-data";
import DashboardMock from "./dashboard-mock";

export default function CtaBlock() {
  return (
    <section className="py-16 sm:py-20" id="pricing">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <div
          className="grid overflow-hidden rounded-[28px] border border-white/[0.08] lg:grid-cols-2"
          style={{
            background:
              "linear-gradient(135deg, rgba(168,85,247,0.14) 0%, rgba(14,17,24,0.98) 42%, rgba(110,168,255,0.1) 100%)",
            boxShadow: "0 0 80px rgba(168,85,247,0.12)",
          }}
        >
          <div className="flex flex-col justify-center p-8 sm:p-10 lg:p-12">
            <h2 className="text-[2rem] font-bold tracking-tight text-white sm:text-[2.35rem]">
              {CTA_BLOCK.title}
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#9b98a8]">
              {CTA_BLOCK.subtext}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={APP_ENTRY}
                className="mkt-grad-btn inline-flex rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(168,85,247,0.4)] transition-transform hover:-translate-y-0.5"
              >
                {CTA_BLOCK.primaryCta}
              </Link>
              <a
                href={DEMO_HREF}
                className="inline-flex rounded-full border border-white/[0.12] px-5 py-3 text-sm font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-white/[0.04]"
              >
                {CTA_BLOCK.secondaryCta}
              </a>
            </div>
          </div>
          <div className="p-6 sm:p-8 lg:p-10">
            <DashboardMock />
          </div>
        </div>
      </div>
    </section>
  );
}
