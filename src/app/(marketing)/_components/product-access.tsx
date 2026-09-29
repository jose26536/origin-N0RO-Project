import Link from "next/link";
import { ArrowRight, Brain, ShieldCheck, Target, Terminal } from "lucide-react";

const PRODUCTS = [
  {
    id: "verify",
    name: "Verify",
    body: "Instant company verification against official sources.",
    href: "/verify",
    cta: "Verify a Company",
    icon: ShieldCheck,
    from: "#00D97E",
    to: "#00D9FF",
  },
  {
    id: "api",
    name: "API",
    body: "Developer-grade intelligence API.",
    href: "/data/docs",
    cta: "View Documentation",
    icon: Terminal,
    from: "#0066FF",
    to: "#00D9FF",
  },
  {
    id: "intel",
    name: "Intelligence",
    body: "AI-powered research and market analysis.",
    href: "/data/intelligence",
    cta: "Try Intelligence",
    icon: Brain,
    from: "#9D4EDD",
    to: "#0066FF",
  },
  {
    id: "leads",
    name: "Leads",
    body: "Qualified B2B company prospects.",
    href: "/data/leads",
    cta: "Generate Leads",
    icon: Target,
    from: "#00D9FF",
    to: "#9D4EDD",
  },
] as const;

export default function ProductAccess() {
  return (
    <section className="py-16 sm:py-24" id="products">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-8">
        <p className="noro-caption text-[#A8AABC]">Product family</p>
        <h2 className="mt-3 max-w-3xl text-[2rem] font-semibold leading-[1.3] text-white sm:text-[2.5rem] sm:font-bold">
          Four ways to use the same evidence.
        </h2>
        <div className="mt-10 grid justify-center gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {PRODUCTS.map((product) => {
            const Icon = product.icon;
            return (
              <Link
                key={product.id}
                href={product.href}
                className="noro-card noro-card-hover group flex h-[320px] w-full max-w-[280px] flex-col justify-between p-6"
              >
                <span
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl"
                  style={{
                    background: `linear-gradient(135deg, ${product.from}, ${product.to})`,
                    boxShadow: "0 0 20px rgba(0,102,255,0.25)",
                  }}
                  aria-hidden
                >
                  <Icon className="h-6 w-6 text-[#0A0E27]" strokeWidth={2.25} />
                </span>
                <div>
                  <h3 className="text-[2rem] font-semibold leading-[1.3] text-white">{product.name}</h3>
                  <p className="mt-2 text-[0.875rem] leading-[1.5] text-[#A8AABC]">{product.body}</p>
                </div>
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#00D9FF] group-hover:text-white">
                  {product.cta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </p>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
