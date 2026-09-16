import Link from "next/link";
import { CAPABILITIES, v1Endpoints } from "@/lib/noro-data/catalog";

export const metadata = {
  title: "NORO Data docs",
  description: "Customer-ready NORO Data API: one key, store-first FX and web intelligence.",
};

export default function DataDocsIndex() {
  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Documentation · one NORO key
        </p>
        <h1 className="mt-2 font-display text-4xl">NORO Data API</h1>
        <p className="mt-3 text-[14px] text-[#9b98a8]">
          NORO Data is a store-first intelligence API. Eligible data is acquired once,
          normalized, and reused across customers while fresh. Authenticate with{" "}
          <code>Authorization: Bearer noro_…</code>. X / Reddit / YouTube / Meta are{" "}
          <strong>not</strong> acquired.
        </p>
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Quick start
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] text-[#9b98a8]">
          <li>
            Open <Link href="/data/console" className="text-violet-300">/data/console</Link> and
            create an account (email only).
          </li>
          <li>Copy the key (shown once). Prefix is <code>noro_</code>.</li>
          <li>
            POST JSON to <code>/api/v1/noro-data/fx/latest</code> with the Bearer header.
          </li>
          <li>Health: GET <code>/api/v1/noro-data/health</code> (no key).</li>
        </ol>
        <p className="mt-4 text-[13px] text-[#6b7280]">
          Developer grant: 500 starter credits. Store hits still meter customer usage (1–5
          credits) but do not repeat provider calls. Prepaid TEST packs are available in the
          console; live Stripe keys are refused.
        </p>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Authentication
        </h2>
        <pre className="mt-3 overflow-auto rounded-2xl bg-black p-4 font-mono text-[12px] text-emerald-200">
          {`Authorization: Bearer noro_YOUR_KEY`}
        </pre>
        <p className="mt-3 text-[13px] text-[#6b7280]">
          Keys are hashed (SHA-256) in Postgres. The secret is shown once. Revoke and rotate
          from the console. A rotated key invalidates the previous secret immediately.
        </p>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Normalized response
        </h2>
        <pre className="mt-3 overflow-auto rounded-2xl bg-black p-4 font-mono text-[12px] text-emerald-200">
          {`{
  "ok": true,
  "requestId": "req_…",
  "capability": "fx.latest",
  "data": { "base": "EUR", "rates": { "USD": 1.17 }, "source": "ECB statistics" },
  "fieldProvenance": { "base": "raw", "rates": "raw" },
  "meta": {
    "provider": "frankfurter-ecb",
    "cached": true,
    "origin": "STORE_HIT",
    "creditsCharged": 1,
    "creditBalance": 499,
    "freshnessSlaSeconds": 86400,
    "commerciallyRedistributable": true
  }
}`}
        </pre>
        <p className="mt-3 text-[13px] text-[#6b7280]">
          <code>meta.origin</code>: <code>STORE_HIT</code> (fresh NORO store),{" "}
          <code>REFRESH</code> (acquired/refreshed once), <code>DERIVED</code> (FX convert from
          stored rates), <code>SEARCH</code> (store-only query), <code>UPSTREAM</code> (served
          without persist — policy or write failure). Customer usage is always metered on
          success. Provider calls are not.
        </p>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Freshness
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#6b7280]">
          <li>FX: 1h serving TTL / 24h SLA. Equivalent requests reuse the stored ECB table.</li>
          <li>
            web.extract / web.metadata: 300s NORO-owned TTL cache of a customer-directed fetch.
            Not a redistributable corpus.
          </li>
          <li>Stale records are refreshed once (single-flight). Stale-serve is not used in V1.</li>
        </ul>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Errors
        </h2>
        <pre className="mt-3 overflow-auto rounded-2xl bg-black p-4 font-mono text-[12px] text-emerald-200">
          {`{ "ok": false, "code": "unauthorized", "message": "…", "fabricated": false }`}
        </pre>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#6b7280]">
          <li>
            <code>unauthorized</code> — missing, unknown, or revoked key (HTTP 401)
          </li>
          <li>
            <code>insufficient_credits</code> — quota exhausted (HTTP 402)
          </li>
          <li>
            <code>rate_limited</code> — per-key per-endpoint (HTTP 429)
          </li>
          <li>
            <code>payload_too_large</code> — JSON body &gt; 32 KiB (HTTP 413)
          </li>
          <li>
            Upstream failure returns an error with <code>fabricated: false</code> — never a silent fake.
          </li>
        </ul>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Rate limits &amp; credits
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#6b7280]">
          <li>fx.latest / fx.convert: 1 credit, 60 req/min</li>
          <li>web.metadata: 2 credits, 30 req/min</li>
          <li>web.extract: 5 credits, 20 req/min</li>
          <li>content.search / entity.profile: 1 credit, 60 req/min</li>
        </ul>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Endpoint catalog
        </h2>
        <ul className="mt-4 space-y-3">
          {v1Endpoints().map((c) => (
            <li key={c.id}>
              <Link
                href={`/data/docs/${c.id}`}
                className="block rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 hover:border-violet-400/40"
              >
                <p className="font-mono text-sm text-violet-200">
                  noro.data.{c.category}.{c.action}
                </p>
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

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Known limitations
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#6b7280]">
          <li>Accounts are email-only (no password). Treat the cookie as the session.</li>
          <li>FX rates are reusable NORO store records with ECB attribution.</li>
          <li>web.extract/metadata use a 300s NORO-owned TTL cache — not a resale corpus.</li>
          <li>geo.lookup is deferred until an operator-held IPINFO_LITE_TOKEN exists.</li>
          <li>X, Reddit, YouTube, Meta, Instagram, and TikTok are not served.</li>
          <li>
            GET /api/v1/noro-data/content/search?q=EUR searches the NORO store only. Requested
            social sources appear in <code>unavailable</code>.
          </li>
        </ul>
        <p className="mt-10 text-[13px] text-[#6b7280]">
          <Link href="/data">← NORO Data</Link>
        </p>
      </div>
    </div>
  );
}
