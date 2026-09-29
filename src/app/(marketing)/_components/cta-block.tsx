import Link from "next/link";
import { CTA_BLOCK } from "@/lib/marketing/pipeline-data";

export default function CtaBlock() {
  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <div
          className="overflow-hidden rounded-2xl px-8 py-14 sm:px-14"
          style={{
            background:
              "linear-gradient(135deg, rgba(124,92,255,0.16) 0%, rgba(5,6,9,0.95) 48%, rgba(0,217,255,0.08) 100%)",
            border: "1px solid rgba(124,92,255,0.2)",
            boxShadow: "0 20px 80px rgba(0,0,0,0.4)",
          }}
        >
          <h2 className="noro-type-h1 max-w-xl">{CTA_BLOCK.title}</h2>
          <p className="noro-type-body-l mt-4 max-w-xl">{CTA_BLOCK.subtext}</p>
          <div className="mt-10 flex flex-wrap gap-4">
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
