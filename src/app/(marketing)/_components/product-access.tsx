import Link from "next/link";

const PRODUCTS = [
  {
    id: "api",
    name: "NORO API",
    body: "Global data through one noro_ API key.",
    href: "/data/api",
    cta: "Get API key",
  },
  {
    id: "leads",
    name: "NORO Leads",
    body: "Find companies and permitted decision-maker enrichment.",
    href: "/data/leads",
    cta: "Open Leads",
  },
  {
    id: "intel",
    name: "NORO Intelligence",
    body: "Track history, changes, signals and watchlists.",
    href: "/data/intelligence",
    cta: "Open Intelligence",
  },
  {
    id: "ask",
    name: "Ask NORO",
    body: "Natural-language access to the NORO data network.",
    href: "/data/leads?tab=ask",
    cta: "Ask NORO",
  },
] as const;

export default function ProductAccess() {
  return (
    <section className="py-16 sm:py-20" id="products">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">
          Access
        </p>
        <h2 className="mt-3 max-w-3xl text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          One data network.
          <span className="block text-[#c4c2d0]">Multiple ways to use it.</span>
        </h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {PRODUCTS.map((product) => (
            <Link
              key={product.id}
              href={product.href}
              className="group rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6 transition-colors hover:border-violet-400/40"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">
                {product.name}
              </p>
              <p className="mt-3 text-[18px] font-semibold leading-snug text-white">{product.body}</p>
              <p className="mt-6 text-[13px] font-semibold text-[#6ea8ff] group-hover:text-white">
                {product.cta} →
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
