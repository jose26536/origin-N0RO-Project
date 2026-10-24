import Link from "next/link";
import { ArrowRight, Brain, ShieldCheck, Target, Terminal } from "lucide-react";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";

const PRODUCTS = [
  {
    id: "verify" as const,
    name: "Verify",
    body: "Official identity from registries. Evidence on every field — not AI guesses.",
    href: "/verify",
    cta: "Verify a Company",
    icon: ShieldCheck,
    features: ["Official registries", "Per-field evidence", "Honest not-found"],
    accent: "#00C853",
  },
  {
    id: "api" as const,
    name: "API",
    body: "Production endpoints. One key. Provenance on every response.",
    href: "/data/api",
    cta: "Open API",
    icon: Terminal,
    features: ["Live endpoints", "Source attribution", "Usage visibility"],
    accent: "#2E7FFF",
  },
  {
    id: "intelligence" as const,
    name: "Intelligence",
    body: "Ask the graph. Answers and optional AI analysis cite stored evidence.",
    href: "/data/intelligence",
    cta: "Open Intelligence",
    icon: Brain,
    features: ["Evidence-backed answers", "Cited AI analysis", "Watchlists & changes"],
    accent: "#7C5CFF",
  },
  {
    id: "leads" as const,
    name: "Leads",
    body: "Qualified B2B companies. Evidence before outreach.",
    href: "/data/leads",
    cta: "Open Leads",
    icon: Target,
    features: ["Qualification rigor", "Lists & pipeline", "Stored match reasons"],
    accent: "#00D9FF",
  },
] as const;

export default function ProductAccess() {
  return (
    <section className="py-20 sm:py-28" id="products">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <p className="noro-caption">Product family</p>
        <h2 className="noro-type-h1 mt-4 max-w-3xl">Four ways to use the same evidence.</h2>
        <p className="noro-type-body-l mt-4 max-w-2xl">
          One intelligence graph. Verify, query, research, or qualify — without inventing rows.
        </p>
        <div className="mt-14 grid justify-center gap-8 sm:grid-cols-2 xl:grid-cols-4">
          {PRODUCTS.map((product) => {
            const Icon = product.icon;
            const offer = LAUNCH_OFFERS[product.id];
            return (
              <Link
                key={product.id}
                href={product.href}
                className="noro-card noro-card-hover group flex min-h-[340px] w-full max-w-[280px] flex-col p-6"
              >
                <span
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl"
                  style={{
                    background: "linear-gradient(135deg, #7C5CFF, #00D9FF)",
                    boxShadow: "0 0 24px rgba(124,92,255,0.25)",
                  }}
                  aria-hidden
                >
                  <Icon className="h-6 w-6 text-[#050609]" strokeWidth={2.25} />
                </span>
                <h3 className="noro-type-h3 mt-5" style={{ color: product.accent }}>
                  {product.name}
                </h3>
                <p className="noro-type-body-s mt-2">{product.body}</p>
                <p className="noro-type-stat mt-4 text-[2rem]" style={{ color: product.accent }}>
                  ${offer.monthlyUsd}
                  <span className="text-base font-normal text-[#6E7281]">/mo</span>
                </p>
                <p className="noro-caption mt-1">
                  {offer.free} {offer.unit} in 2-day trial · then {offer.limit.toLocaleString()}/month
                </p>
                <ul className="mt-auto space-y-1.5 pt-4 text-[13px] text-[#A8AABC]">
                  {product.features.map((f) => (
                    <li key={f}>· {f}</li>
                  ))}
                </ul>
                <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#7C5CFF] group-hover:text-[#00D9FF]">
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
