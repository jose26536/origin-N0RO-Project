import Link from "next/link";
import { publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { ApiExample } from "@/components/noro-data/ApiExample";
import { DashboardHero } from "@/components/noro-data/DashboardHero";
import { DOCS_PRODUCT } from "@/lib/noro-data/architecture";
import { NdCode } from "@/components/noro-data/ui";

export const metadata = {
  title: "Docs — NORO Platform Documentation",
  description: "Authentication, endpoints, credits, and provenance — written for production.",
};

const NAV = [
  ["#quickstart", "Quickstart"],
  ["#authentication", "Authentication"],
  ["#keys", "API keys"],
  ["#credits", "Credits"],
  ["#limits", "Rate limits"],
  ["#response", "Response format"],
  ["#origin", "Origin semantics"],
  ["#errors", "Errors"],
  ["#endpoints", "Endpoints"],
  ["#billing", "Billing"],
  ["#security", "Security"],
] as const;

export default function DataDocsIndex() {
  const live = publicLiveEndpoints();
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-1 py-2 sm:px-2 lg:grid-cols-[220px_1fr]">
      <aside className="hidden lg:block">
        <nav className="noro-panel sticky top-24 space-y-1 rounded-2xl p-3 text-[13px]">
          <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C0C4D4]">
            On this page
          </p>
          {NAV.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="block rounded-xl px-3 py-2 text-[#9b98a8] transition-colors hover:bg-[rgba(192,196,212,0.08)] hover:text-white"
            >
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <article className="max-w-3xl space-y-12 text-[14px] leading-relaxed text-[#A8AABC]">
        <DashboardHero
          product={DOCS_PRODUCT.name}
          title={DOCS_PRODUCT.title}
          subtitle={DOCS_PRODUCT.subtitle}
          accent={DOCS_PRODUCT.accent}
        />
        <p className="-mt-4 rounded-2xl border border-[rgba(192,196,212,0.14)] bg-[rgba(26,29,46,0.55)] px-5 py-4">
          Store-first data infrastructure. Acquire once, normalize, store, refresh once, serve many
          customers. One <code className="text-white">noro_</code> key.
        </p>

        <section id="quickstart">
          <h2 className="font-display text-2xl text-white">Quickstart</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              Create an account at <Link href="/data/api" className="text-violet-300">/data/api</Link>.
            </li>
            <li>Copy the key (shown once).</li>
              <li>POST <code>/api/v1/fx/latest</code> or <code>/api/v1/noro-data/fx/latest</code>.</li>
              <li>
                Intelligence: <Link href="/data/docs/intelligence" className="text-violet-300">trends, entities, watchlists</Link>.
              </li>
            <li>A 200 with <code>origin</code> / <code>meta.origin</code> is a successful first call.</li>
          </ol>
          <div className="mt-4">
            <ApiExample />
          </div>
        </section>

        <section id="authentication">
          <h2 className="font-display text-2xl text-white">Authentication</h2>
          <NdCode>{`Authorization: Bearer noro_YOUR_KEY`}</NdCode>
          <p className="mt-3">
            Console login uses email and password with an HTTP-only session cookie. API
            calls use the key, not the cookie.
          </p>
        </section>

        <section id="keys">
          <h2 className="font-display text-2xl text-white">API keys</h2>
          <p>
            Prefix <code>noro_</code>. Shown once. Stored as SHA-256. Rotate mints a new
            secret and revokes the old one. Revoke fails closed immediately.
          </p>
        </section>

        <section id="credits">
          <h2 className="font-display text-2xl text-white">Credits</h2>
          <p>
            Successful calls debit account credits, including STORE_HIT. Failed upstream
            calls are not charged. Public NORO API subscription is $59/month (live Stripe)
            with a 2-day free trial, card required, then monthly unless canceled. Unused
            prepaid credits are not refunded.
          </p>
        </section>

        <section id="limits">
          <h2 className="font-display text-2xl text-white">Rate limits</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            <li>fx.latest / fx.convert — 1 credit, 60 / min</li>
            <li>web.metadata — 2 credits, 30 / min</li>
            <li>web.extract — 5 credits, 20 / min</li>
            <li>entity.profile — 1 credit, Wikidata CC0, 24h store</li>
            <li>market.indicator — 1 credit, World Bank Open Data CC BY 4.0, 24h store</li>
            <li>content.search / search.multi — 1 credit, store-first universal search</li>
            <li>companies.search / people.search / leads.search — 1 credit, store-first discovery. Collect is not bundled.</li>
            <li>companies.profile — 28 credits when a collect is required (covers assumed $0.01 upstream + 60% floor). STORE_HIT charges the same NORO price with $0 provider COGS.</li>
            <li>YouTube endpoints — implemented, REQUIRES PROVIDER APPROVAL until NORO sets YOUTUBE_API_KEY. 1–2 credits.</li>
          </ul>
        </section>

        <section id="response">
          <h2 className="font-display text-2xl text-white">Response format</h2>
          <NdCode>{`{
  "ok": true,
  "request_id": "req_…",
  "requestId": "req_…",
  "capability": "fx.latest",
  "data": {},
  "source": "Frankfurter host + ECB statistics",
  "origin": "STORE_HIT",
  "freshness": "fresh",
  "provenance": { "base": "raw" },
  "credits_used": 1,
  "credits_remaining": 499,
  "pagination": null,
  "fieldProvenance": { "base": "raw" },
  "meta": {
    "provider": "frankfurter-ecb",
    "origin": "STORE_HIT",
    "creditsCharged": 1,
    "creditBalance": 499
  }
}`}</NdCode>
        </section>

        <section id="origin">
          <h2 className="font-display text-2xl text-white">Origin semantics</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li><code>STORE_HIT</code> — fresh NORO store record, no upstream call.</li>
            <li><code>REFRESH</code> — acquired or refreshed once, then stored.</li>
            <li><code>DERIVED</code> — computed from a stored record (FX convert).</li>
            <li><code>UPSTREAM</code> — served without persist (policy or write failure).</li>
            <li><code>SEARCH</code> — query over stored NORO records, with optional YouTube acquire when requested and configured.</li>
          </ul>
          <p className="mt-3">
            This is store-first, not a customer-by-customer proxy. FX rates are reusable
            with ECB attribution. Web extract/metadata is a 300s NORO-owned TTL cache,
            not a redistributable page corpus. B2B company profiles are acquired on
            demand from the requesting customer&apos;s prepaid balance, then reused as
            STORE_HIT where provider terms permit. YouTube Data API v3 is implemented with a
            NORO-owned key and is not advertised LIVE until that credential is configured.
            Customers never send a Google, Apollo, or Coresignal key. Reddit remains deferred.
          </p>
        </section>

        <section id="errors">
          <h2 className="font-display text-2xl text-white">Errors</h2>
          <NdCode>{`{ "ok": false, "code": "unauthorized", "message": "…", "fabricated": false }`}</NdCode>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            <li>401 unauthorized — missing, unknown, or revoked key</li>
            <li>402 PAYMENT_REQUIRED / insufficient_credits — prepaid NORO balance cannot cover the charge. The paid provider is not called. NORO does not finance upstream usage.</li>
            <li>402 negative_margin_block — expected margin below the configured floor. Upstream is not called.</li>
            <li>429 rate_limited</li>
            <li>413 payload_too_large (32 KiB)</li>
          </ul>
          <p className="mt-3">Upstream failure never returns fabricated data.</p>
        </section>

        <section id="endpoints">
          <h2 className="font-display text-2xl text-white">Endpoints</h2>
          <ul className="mt-4 space-y-3">
            {live.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/data/docs/${c.id}`}
                  className="block rounded-xl border border-white/[0.08] bg-[#0e1118] p-4 hover:border-violet-400/40"
                >
                  <p className="font-mono text-sm text-violet-200">
                    POST /api/v1/noro-data/{c.category}/{c.action}
                  </p>
                  <p className="mt-1 text-[13px]">{c.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="billing">
          <h2 className="font-display text-2xl text-white">Billing</h2>
          <p>
            Prepaid TEST Checkout. Webhook{" "}
            <code>/api/noro-data/billing/webhook</code> grants credits once per Stripe
            event. Duplicate deliveries do not double-grant. Live Stripe keys are refused.
          </p>
        </section>

        <section id="security">
          <h2 className="font-display text-2xl text-white">Security</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            <li>Passwords hashed with bcrypt. Sessions are signed HTTP-only cookies.</li>
            <li>API keys hashed SHA-256. Isolation by key, not by guessing emails.</li>
            <li>SSRF controls on customer-supplied URLs. No private/link-local targets.</li>
            <li>Operator console is fail-closed without NORO_INTERNAL_OPERATOR_KEY.</li>
          </ul>
        </section>
      </article>
    </div>
  );
}
