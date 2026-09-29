import Link from "next/link";
import { CTA_BLOCK } from "@/lib/marketing/pipeline-data";

export default function CtaBlock() {
  return (
    <section className="py-16 sm:py-24">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-8">
        <div
          className="noro-glass overflow-hidden rounded-2xl px-8 py-12 sm:px-12"
          style={{
            background:
              "linear-gradient(135deg, rgba(0,102,255,0.16) 0%, rgba(17,22,41,0.95) 45%, rgba(0,217,255,0.08) 100%)",
            boxShadow: "0 0 64px rgba(0,102,255,0.12)",
          }}
        >
          <h2 className="max-w-xl text-[2rem] font-semibold leading-[1.3] tracking-tight text-white sm:text-[2.5rem] sm:font-bold">
            {CTA_BLOCK.title}
          </h2>
          <p className="mt-4 max-w-xl text-[1.125rem] leading-[1.6] text-[#A8AABC]">
            {CTA_BLOCK.subtext}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/verify" className="noro-btn noro-btn-primary">
              {CTA_BLOCK.primaryCta}
            </Link>
            <Link href="#products" className="noro-btn noro-btn-secondary">
              {CTA_BLOCK.secondaryCta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
