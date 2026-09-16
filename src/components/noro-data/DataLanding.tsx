import Link from "next/link";
import { customerSurfaceCatalog, INTEL_ENDPOINTS, publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { PORTFOLIO_POLICY } from "@/lib/noro-data/policy";
import { PRICING_POLICY } from "@/lib/noro-data/pricing";
import { buildSourceRegistry, metaStatus } from "@/lib/noro-data/source-registry";
import { ApiExample } from "@/components/noro-data/ApiExample";
import { NdBadge, NdCard } from "@/components/noro-data/ui";

const STEPS = [
  { title: "Store first", body: "NORO checks the Data Store before any paid provider. Reusable fresh data is STORE_HIT." },
  { title: "Customer funds usage", body: "Paid upstream is reserved from the caller's prepaid noro_ balance. NORO never subsidizes provider COGS." },
  { title: "Normalize", body: "Every response uses one schema with provenance, origin, provider cost, and gross margin." },
  { title: "Refresh once", body: "A single-flight lock refreshes stale data once, not per customer." },
  { title: "Serve many", body: "Later customers pay the NORO price against stored data. Provider COGS drops to $0 where terms permit." },
];

const ORIGINS = [
  { id: "STORE_HIT", body: "Fresh record served from the NORO store. No upstream call." },
  { id: "REFRESH", body: "Missing or expired. NORO acquired or refreshed once, then stored if terms allow." },
  { id: "DERIVED", body: "Computed from a stored record (FX convert from the stored rate table)." },
  { id: "UPSTREAM", body: "Served from the provider without persisting — policy or write failure." },
  { id: "SEARCH", body: "Universal or store search composed from stored and newly acquired records." },
  { id: "BYOK", body: "Customer-supplied credential path. Not enabled for YouTube in this launch." },
];

function toneFor(availability: string): "ok" | "warn" | "live" | "neutral" {
  if (availability === "GREEN") return "ok";
  if (availability === "YELLOW") return "warn";
  if (availability === "CREDENTIAL_BLOCKED" || availability === "DISABLED") return "neutral";
  return "warn";
}

export function DataLanding() {
  const live = publicLiveEndpoints();
  const surface = customerSurfaceCatalog();
  const coming = surface.filter((s) => s.status === "COMING");
  const approval = surface.filter((s) => s.status === "REQUIRES PROVIDER APPROVAL");
  const registry = buildSourceRegistry();
  const meta = metaStatus();
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-violet-300">
        NORO Data
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[1.05] text-white sm:text-6xl">
        One key. Multiple sources. Normalized intelligence.
      </h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-[#9b98a8]">
        One NORO account, one <code className="text-white">noro_</code> API key, one
        credit balance. Acquire, store, join, track history, analyze, rank, then
        sell intelligence. Live historical corpus is ECB reference rates and World
        Bank indicators.         Authenticate with{" "}
        <code className="text-white">Authorization: Bearer noro_…</code>.
        Customers never send Apollo or Coresignal credentials. Paid provider
        calls run only after prepaid NORO credits cover the charge.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/data/console"
          className="rounded-lg bg-violet-600 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-violet-500"
        >
          Console
        </Link>
        <Link
          href="/data/docs"
          className="rounded-lg border border-white/12 px-5 py-2.5 text-[13px] text-white hover:bg-white/[0.04]"
        >
          Docs
        </Link>
        <Link
          href="/data/playground"
          className="rounded-lg border border-white/12 px-5 py-2.5 text-[13px] text-[#c4c2d0] hover:text-white"
        >
          Playground
        </Link>
        <Link
          href="/api/v1/catalog"
          className="rounded-lg border border-white/12 px-5 py-2.5 text-[13px] text-[#c4c2d0] hover:text-white"
        >
          API catalog
        </Link>
      </div>

      <div className="mt-14 grid gap-3 sm:grid-cols-5">
        {STEPS.map((step, i) => (
          <NdCard key={step.title} className="p-4">
            <p className="text-[11px] text-[#6b7280]">{String(i + 1).padStart(2, "0")}</p>
            <h2 className="mt-2 text-[14px] font-semibold text-white">{step.title}</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-[#9b98a8]">{step.body}</p>
          </NdCard>
        ))}
      </div>

      <h2 className="mt-16 font-display text-3xl text-white">API catalog</h2>
      <p className="mt-2 text-[13px] text-[#9b98a8]">
        {PORTFOLIO_POLICY.freeTierCredits} developer credits on signup. Successful
        calls consume credits, including store hits. Status: LIVE.
      </p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.12em] text-[#9b98a8]">
            <tr>
              <th className="px-4 py-3">Endpoint</th>
              <th className="px-4 py-3">Credits</th>
              <th className="px-4 py-3">Policy</th>
            </tr>
          </thead>
          <tbody>
            {live.map((c) => (
              <tr key={c.id} className="border-t border-white/[0.06]">
                <td className="px-4 py-3">
                  <Link href={`/data/docs/${c.id}`} className="text-violet-300 hover:text-white">
                    {c.category}/{c.action}
                  </Link>
                  <p className="text-[#6b7280]">{c.summary}</p>
                </td>
                <td className="px-4 py-3 text-white">{c.credits}</td>
                <td className="px-4 py-3">
                  <NdBadge tone={c.commerciallyRedistributable ? "ok" : "warn"}>
                    {c.commerciallyRedistributable ? "Reusable" : "TTL cache"}
                  </NdBadge>
                  <span className="ml-2">
                    <NdBadge tone="live">LIVE</NdBadge>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-16 font-display text-3xl text-white">Intelligence APIs</h2>
      <p className="mt-2 text-[13px] text-[#9b98a8]">
        Same <code className="text-white">noro_</code> key. Rankings are deterministic
        from stored observations. STORE_HIT is still billed — NORO created the
        history, joins, and signals.{" "}
        <Link href="/data/docs/intelligence" className="text-violet-300">
          Intelligence docs
        </Link>
        .
      </p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.12em] text-[#9b98a8]">
            <tr>
              <th className="px-4 py-3">Endpoint</th>
              <th className="px-4 py-3">Credits</th>
            </tr>
          </thead>
          <tbody>
            {INTEL_ENDPOINTS.map((c) => (
              <tr key={c.id} className="border-t border-white/[0.06]">
                <td className="px-4 py-3">
                  <code className="text-violet-300">{c.path}</code>
                  <p className="text-[#6b7280]">{c.summary}</p>
                </td>
                <td className="px-4 py-3 text-white">{c.credits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-16 font-display text-3xl text-white">Source status</h2>
      <p className="mt-2 text-[13px] text-[#9b98a8]">
        Availability is declared, not inferred from technical access. Redistribution
        rights are never assumed from an HTTP 200.
      </p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.12em] text-[#9b98a8]">
            <tr>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Endpoint</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3">Storage</th>
            </tr>
          </thead>
          <tbody>
            {registry.map((row) => (
              <tr key={`${row.source}:${row.endpoint}`} className="border-t border-white/[0.06]">
                <td className="px-4 py-3 text-white">{row.source}</td>
                <td className="px-4 py-3 text-[#9b98a8]">{row.endpoint}</td>
                <td className="px-4 py-3">
                  <NdBadge tone={toneFor(row.availability)}>{row.availability}</NdBadge>
                </td>
                <td className="px-4 py-3 text-[#9b98a8]">{row.storagePolicy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] text-[#6b7280]">
        Meta: Facebook {meta.facebook} · Instagram {meta.instagram} · Threads {meta.threads}.
        {" "}
        {meta.detail}
      </p>

      <h2 className="mt-16 font-display text-3xl text-white">Call it</h2>
      <p className="mt-2 mb-6 text-[13px] text-[#9b98a8]">
        Real host, real path, real schema. Replace the key. Unified aliases:
        <code className="text-white"> /api/v1/search</code>,{" "}
        <code className="text-white">/api/v1/fx/*</code>,{" "}
        <code className="text-white">/api/v1/web/*</code>.
      </p>
      <ApiExample />

      <h2 className="mt-16 font-display text-3xl text-white">Origin</h2>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {ORIGINS.map((item) => (
          <NdCard key={item.id} className="p-4">
            <code className="text-[12px] text-violet-200">{item.id}</code>
            <p className="mt-2 text-[13px] leading-relaxed text-[#9b98a8]">{item.body}</p>
          </NdCard>
        ))}
      </div>

      <h2 className="mt-16 font-display text-3xl text-white">Pricing / credits</h2>
      <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#9b98a8]">
        Prepaid credits. No uncontrolled overages. Free trial credits on signup,
        then pay-per-use packs ({PRICING_POLICY.volumeDiscounts.map((p) => `${p.credits.toLocaleString()} / $${p.priceUsd}`).join(", ")}).
        Volume discounts are list prices, not market-validated WTP. Configured
        gross-margin floor: {PRICING_POLICY.marginFloorPct}%. Checkout currently
        runs in Stripe TEST mode. Live money is refused. NORO does not
        bulk-purchase Apollo/Coresignal data and does not pre-enrich millions of
        contacts. Expensive records are acquired on demand, funded by the
        requesting customer, then reused from the NORO Store where licensing
        permits.
      </p>

      <div className="mt-16 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] p-5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-amber-200">
            Requires provider approval
          </p>
          <ul className="mt-3 space-y-2 text-[13px] text-[#9b98a8]">
            {approval.map((row) => (
              <li key={row.id}>
                <code className="text-white">{row.path}</code>
                <span className="mt-0.5 block text-[12px]">{row.summary}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-[#6b7280]">
            YouTube uses a NORO-owned Google credential. Customers still authenticate with
            a noro_ key only. Reddit, X, Meta, Instagram, Threads, and TikTok are not LIVE.
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] p-5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">Coming / deferred</p>
          <ul className="mt-3 space-y-2 text-[13px] text-[#9b98a8]">
            {coming.map((row) => (
              <li key={row.id}>
                <code className="text-white">{row.path}</code>
                <span className="mt-0.5 block text-[12px]">{row.summary}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
