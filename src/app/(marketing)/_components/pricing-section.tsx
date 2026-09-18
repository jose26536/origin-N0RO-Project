import Link from "next/link";

export default function PricingSection() {
  return (
    <section className="py-16 sm:py-20" id="pricing">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">Pricing</p>
        <h2 className="mt-3 text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          Prepaid credits. No fabricated scale.
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#9b98a8]">
          Create a noro_ key at no charge. Successful API, Leads, and Intelligence usage draws from
          a prepaid NORO credit balance. Paid upstream enrichment is customer-funded and requires
          confirmation. Checkout, where enabled, is Stripe TEST mode.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/data/api"
            className="mkt-grad-btn inline-flex rounded-full px-5 py-3 text-sm font-semibold text-white"
          >
            Get API key
          </Link>
          <Link
            href="/data/docs"
            className="inline-flex rounded-full border border-white/12 px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.04]"
          >
            Read docs
          </Link>
        </div>
      </div>
    </section>
  );
}
