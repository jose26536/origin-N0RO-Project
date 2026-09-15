import Link from "next/link";
import { CAPABILITIES } from "@/lib/noro-data/catalog";
import { PORTFOLIO_POLICY } from "@/lib/noro-data/policy";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";

export function DataLanding() {
  return (
    <div className="marketing-root min-h-dvh">
      <header className="border-b border-white/[0.08] bg-[#05060a]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <NoroWordmark size={32} />
          </Link>
          <nav className="flex items-center gap-4 text-[13px]">
            <Link href="/data/docs" className="text-[#c4c2d0] hover:text-white">
              Docs
            </Link>
            <Link href="/data/console" className="text-[#c4c2d0] hover:text-white">
              Console
            </Link>
            <Link
              href="/data/console"
              className="mkt-grad-btn rounded-full px-4 py-2 font-semibold text-white"
            >
              Get sandbox key
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Product 2 · Free developer beta · One NORO API key
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[1.05] text-white">
          NORO Data — one key, five real endpoints.
        </h1>
        <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-[#9b98a8]">
          A standalone data API for external developers. Authenticate with{" "}
          <code className="text-white">Authorization: Bearer noro_…</code>. You do not bring
          Frankfurter, IPinfo, or site-scrape credentials. X, Reddit, YouTube, and Meta are{" "}
          <strong className="text-white">not in V1</strong> — they are deferred until NORO holds
          a permitted provider relationship. Billing is not live: this is a limited free beta
          (currently <strong className="text-white">0/10</strong> paying customers).
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/data/console"
            className="mkt-grad-btn rounded-full px-5 py-2.5 text-[13px] font-semibold text-white"
          >
            Open customer console
          </Link>
          <Link
            href="/data/docs"
            className="rounded-full border border-white/[0.12] px-5 py-2.5 text-[13px] text-white hover:bg-white/[0.04]"
          >
            Endpoint docs
          </Link>
          <Link
            href="/internal/data"
            className="rounded-full border border-white/[0.12] px-5 py-2.5 text-[13px] text-[#9b98a8] hover:text-white"
          >
            Operator console
          </Link>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {[
            {
              title: "Customer console",
              body: "Signup, scoped keys, credits, playground, docs, support. No sales call.",
            },
            {
              title: "Gateway",
              body: "Quota, spend, kill switch, primary → fallback → circuit breaker. Never silent fabricated data.",
            },
            {
              title: "Legal gate",
              body: "Every capability carries accessible ≠ commercially redistributable. V1 is 5 endpoints, not a platform.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5"
            >
              <h2 className="text-[15px] font-semibold text-white">{card.title}</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[#9b98a8]">{card.body}</p>
            </div>
          ))}
        </div>

        <h2 className="mt-16 font-display text-3xl text-white">V1 endpoints</h2>
        <p className="mt-2 text-[13px] text-[#9b98a8]">
          Capped at 3–5. Free sandbox grant: {PORTFOLIO_POLICY.freeTierCredits} credits
          (placeholder policy).
        </p>
        <div className="mt-6 overflow-hidden rounded-2xl border border-white/[0.08]">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.12em] text-[#9b98a8]">
              <tr>
                <th className="px-4 py-3">SDK</th>
                <th className="px-4 py-3">Credits</th>
                <th className="px-4 py-3">Legal</th>
                <th className="px-4 py-3">State</th>
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((c) => (
                <tr key={c.id} className="border-t border-white/[0.06]">
                  <td className="px-4 py-3">
                    <Link href={`/data/docs/${c.id}`} className="text-violet-300 hover:text-white">
                      noro.data.{c.category}.{c.action}
                    </Link>
                    <p className="text-[#6b7280]">{c.summary}</p>
                  </td>
                  <td className="px-4 py-3 text-white">{c.credits}</td>
                  <td className="px-4 py-3 text-[#c4c2d0]">{c.legal}</td>
                  <td className="px-4 py-3 text-emerald-300">{c.state}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
