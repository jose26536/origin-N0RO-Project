import Link from "next/link";
import { CTA_BLOCK } from "@/lib/marketing/pipeline-data";

export default function CtaBlock() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <div
          className="overflow-hidden rounded-[28px] border border-white/[0.08] px-8 py-12 sm:px-12"
          style={{
            background:
              "linear-gradient(135deg, rgba(168,85,247,0.14) 0%, rgba(14,17,24,0.98) 42%, rgba(110,168,255,0.1) 100%)",
            boxShadow: "0 0 80px rgba(168,85,247,0.12)",
          }}
        >
          <h2 className="max-w-xl text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.6rem]">
            {CTA_BLOCK.title}
          </h2>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#9b98a8]">
            {CTA_BLOCK.subtext}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/data"
              className="mkt-grad-btn inline-flex rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(168,85,247,0.4)] transition-transform hover:-translate-y-0.5"
            >
              {CTA_BLOCK.primaryCta}
            </Link>
            <Link
              href="/data/api"
              className="inline-flex rounded-full border border-white/[0.12] px-5 py-3 text-sm font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-white/[0.04]"
            >
              {CTA_BLOCK.secondaryCta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
