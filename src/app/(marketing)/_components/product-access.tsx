import Link from "next/link";

const PRODUCTS = [
  {
    id: "api",
    name: "NORO API",
    body: "Build with company intelligence. One key, playground, live endpoints.",
    href: "/data/api",
    cta: "Open API",
  },
  {
    id: "leads",
    name: "NORO Leads",
    body: "Find prospects and turn them into conversations. Cold email lives here.",
    href: "/data/leads",
    cta: "Open Leads",
  },
  {
    id: "intel",
    name: "NORO Intelligence",
    body: "Ask, research and monitor companies and markets on the historical graph.",
    href: "/data/intelligence",
    cta: "Open Intelligence",
  },
] as const;

export default function ProductAccess() {
  return (
    <section className="py-16 sm:py-20" id="products">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#a855f7]">
          Available now · NORO Data
        </p>
        <h2 className="mt-3 max-w-3xl text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          Three Data products.
          <span className="block text-[#c4c2d0]">API · Leads · Intelligence.</span>
        </h2>
        <p className="mt-4 max-w-2xl text-[14px] text-[#9b98a8]">
          NORO
          {" "}
          <span className="text-white">Data</span>
          {" "}
          is live. NORO Pay and NORO Card are coming next / private beta — not this workspace.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PRODUCTS.map((product) => (
            <Link
              key={product.id}
              href={product.href}
              className="group rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6 transition-colors hover:border-violet-400/40"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a855f7]">
                {product.name}
              </p>
              <p className="mt-3 text-[17px] font-semibold leading-snug text-white">{product.body}</p>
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
