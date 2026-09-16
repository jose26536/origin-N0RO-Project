import Link from "next/link";
import { CAPABILITIES, v1Endpoints } from "@/lib/noro-data/catalog";

export const metadata = {
  title: "NORO Data docs",
  description: "Endpoint reference for the NORO Data sandbox gateway.",
};

export default function DataDocsIndex() {
  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Documentation · indexable endpoint pages
        </p>
        <h1 className="mt-2 font-display text-4xl">NORO Data API</h1>
        <p className="mt-3 text-[14px] text-[#9b98a8]">
          POST <code>/api/v1/noro-data/&lt;category&gt;/&lt;action&gt;</code> with{" "}
          <code>Authorization: Bearer noro_…</code>. One NORO key. Store-first: a second
          customer requesting equivalent fresh FX does not trigger a second Frankfurter call.
          X / Reddit / YouTube / Meta are <strong>not</strong> acquired.
        </p>
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Quick start
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] text-[#9b98a8]">
          <li>Open /data/console and create a sandbox account.</li>
          <li>Copy the key (shown once). Prefix is noro_.</li>
          <li>
            POST JSON to /api/v1/noro-data/fx/latest with the Bearer header.
          </li>
          <li>Health: GET /api/v1/noro-data/health (no key).</li>
        </ol>
        <p className="mt-4 text-[13px] text-[#6b7280]">
          Free grant: 500 starter credits. Store hits meter customer usage (1–5 credits) but
          do not repeat provider calls. Prepaid TEST packs exist; live Stripe keys are refused.
        </p>
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Known limitations
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#6b7280]">
          <li>API keys are hashed (SHA-256) in Postgres. The secret is shown once at creation.</li>
          <li>FX rates are reusable NORO store records with ECB attribution.</li>
          <li>web.extract/metadata use a 300s NORO-owned TTL cache — not a resale corpus.</li>
          <li>geo.lookup is deferred until an operator-held IPINFO_LITE_TOKEN exists.</li>
          <li>X, Reddit, YouTube, Meta, Instagram, and TikTok are not served.</li>
          <li>
            GET /api/v1/noro-data/content/search?q=EUR searches the NORO store only.
          </li>
        </ul>
        <ul className="mt-8 space-y-3">
          {v1Endpoints().map((c) => (
            <li key={c.id}>
              <Link
                href={`/data/docs/${c.id}`}
                className="block rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 hover:border-violet-400/40"
              >
                <p className="font-mono text-sm text-violet-200">noro.data.{c.category}.{c.action}</p>
                <p className="mt-1 text-[13px] text-[#9b98a8]">{c.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
        {CAPABILITIES.filter((c) => c.state === "deferred").map((c) => (
          <p key={c.id} className="mt-4 text-[13px] text-[#6b7280]">
            Deferred: noro.data.{c.category}.{c.action} — {c.summary}
          </p>
        ))}
        <p className="mt-10 text-[13px] text-[#6b7280]">
          <Link href="/data">← NORO Data</Link>
        </p>
      </div>
    </div>
  );
}
