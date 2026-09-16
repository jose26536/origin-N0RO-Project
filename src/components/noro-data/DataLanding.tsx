import Link from "next/link";
import { NORO_PRODUCTS } from "@/lib/noro-data/products";
import { NdCard } from "@/components/noro-data/ui";

const ENGINE = [
  { title: "Acquire", body: "Customer-funded collection from cleared providers." },
  { title: "Store", body: "Canonical records with provenance. Store-first on every request." },
  { title: "Join", body: "One company, one person — Apollo and Coresignal do not duplicate entities." },
  { title: "Track", body: "Append-only snapshots. Change detection when source policy allows." },
  { title: "Analyze", body: "Derived signals from the NORO corpus, not raw provider dumps." },
  { title: "Rank", body: "Deterministic rankings from stored observations." },
];

export function DataLanding() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--noro-accent)]">
        NORO Data
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[1.05] text-white sm:text-6xl">
        One data network.
        <span className="block text-[var(--noro-text-muted)]">Three ways to use it.</span>
      </h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-[var(--noro-text-muted)]">
        One account, one wallet, one graph. Choose the surface that matches the
        job — developers, sales/growth, or intelligence — without merging them
        into one dashboard.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/data/console"
          className="rounded-lg bg-[var(--noro-accent)] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[var(--noro-accent-hover)]"
        >
          Create account
        </Link>
        <Link
          href="/data/sources"
          className="rounded-lg border border-[var(--noro-border)] px-5 py-2.5 text-[13px] text-white hover:bg-white/[0.04]"
        >
          Sources
        </Link>
        <Link
          href="/data/docs"
          className="rounded-lg border border-[var(--noro-border)] px-5 py-2.5 text-[13px] text-[var(--noro-text-muted)] hover:text-white"
        >
          API docs
        </Link>
      </div>

      <div className="mt-14 grid gap-3 md:grid-cols-3">
        {NORO_PRODUCTS.map((product) => (
          <Link key={product.id} href={product.href} className="group">
            <NdCard className="h-full transition-colors group-hover:border-[var(--noro-accent)]/40">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--noro-accent)]">
                {product.id === "api" ? "API" : product.id === "leads" ? "Leads" : "Intelligence"}
              </p>
              <h2 className="mt-2 font-display text-2xl text-white">{product.name}</h2>
              <p className="mt-2 text-[15px] text-white">{product.tagline}</p>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--noro-text-muted)]">
                {product.id === "api"
                  ? "Build with normalized multi-source data."
                  : product.id === "leads"
                    ? "Find companies, people and professional contacts."
                    : "Track change, trends and momentum over time."}
              </p>
              <p className="mt-4 text-[12px] text-[#6b7280]">
                {product.customer} · {product.model}
              </p>
            </NdCard>
          </Link>
        ))}
      </div>

      <h2 className="mt-16 font-display text-3xl text-white">Shared engine</h2>
      <p className="mt-2 max-w-2xl text-[14px] text-[var(--noro-text-muted)]">
        All three products consume the same NORO Data Engine. A company found in
        Leads is the same canonical company on the API and in Intelligence.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {ENGINE.map((step, i) => (
          <NdCard key={step.title} className="p-4">
            <p className="text-[11px] text-[#6b7280]">{String(i + 1).padStart(2, "0")}</p>
            <h3 className="mt-2 text-[14px] font-semibold text-white">{step.title}</h3>
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--noro-text-muted)]">{step.body}</p>
          </NdCard>
        ))}
      </div>
    </main>
  );
}
