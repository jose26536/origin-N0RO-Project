import Link from "next/link";
import {
  ArrowRight,
  Brain,
  Building2,
  MessageSquareText,
  MoreHorizontal,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";

const PRODUCTS = [
  {
    name: "Verify",
    description: "Official company identity from registries with evidence on every field.",
    href: "/verify",
    icon: ShieldCheck,
    accent: "#00C853",
  },
  {
    name: "Intelligence",
    description: "Research command center — grounded answers from the stored evidence graph.",
    href: "/data/intelligence",
    icon: Brain,
    accent: "#7C5CFF",
  },
  {
    name: "Ask AI",
    description: "Natural-language entry that routes to the right NORO product with one click.",
    href: "/data",
    icon: MessageSquareText,
    accent: "#00D9FF",
  },
  {
    name: "Company Data",
    description: "Curated company datasets and API access with clear provenance and terms.",
    href: "/company-data",
    icon: Building2,
    accent: "#2E7FFF",
  },
  {
    name: "Marketplace",
    description: "Buy and sell datasets through rights-gated import, review, and checkout.",
    href: "/data/marketplace",
    icon: ShoppingBag,
    accent: "#F0ABFC",
  },
  {
    name: "More Solutions",
    description: "Leads, API, documentation, and launch resources for your stack.",
    href: "/resources",
    icon: MoreHorizontal,
    accent: "#A8AABC",
  },
] as const;

export default function ReferenceProductsSection() {
  return (
    <section className="lr-products" id="products">
      <div className="lr-products__inner">
        <p className="lr-eyebrow">Powerful products for modern teams</p>
        <h2 className="lr-hero__title mt-3 text-[clamp(1.75rem,3vw,2.5rem)]">
          One platform. <span className="lr-hero__title-accent">Six ways to work.</span>
        </h2>
        <p className="lr-hero__body mt-3 max-w-2xl">
          Each product connects to the same NORO evidence architecture — no invented rows, no fake verification.
        </p>
        <div className="lr-products__grid">
          {PRODUCTS.map((product) => {
            const Icon = product.icon;
            return (
              <Link key={product.name} href={product.href} className="lr-product-card group">
                <span
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl"
                  style={{
                    background: `linear-gradient(135deg, ${product.accent}, rgba(255,255,255,0.08))`,
                    boxShadow: `0 0 24px ${product.accent}33`,
                  }}
                  aria-hidden
                >
                  <Icon className="h-5 w-5 text-[#050609]" strokeWidth={2.25} />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-white">{product.name}</h3>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-white/55">{product.description}</p>
                <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#00D9FF] group-hover:text-white">
                  Learn more
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
