import Link from "next/link";
import { customerSurfaceCatalog, publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { PORTFOLIO_POLICY } from "@/lib/noro-data/policy";
import { ApiExample } from "@/components/noro-data/ApiExample";
import { NdBadge, NdCard } from "@/components/noro-data/ui";

const STEPS = [
  { title: "Acquire once", body: "NORO fetches an eligible source when data is missing or stale." },
  { title: "Normalize", body: "Every response uses one schema with provenance on each field." },
  { title: "Store", body: "Reusable records live in the NORO Data Store, keyed and hashed." },
  { title: "Refresh", body: "A single-flight lock refreshes stale data once, not per customer." },
  { title: "Serve many", body: "Equivalent fresh requests return STORE_HIT. Customers still pay credits." },
];

const ORIGINS = [
  { id: "STORE_HIT", body: "Fresh record served from the NORO store. No upstream call." },
  { id: "REFRESH", body: "Missing or expired. NORO acquired or refreshed once, then stored." },
  { id: "DERIVED", body: "Computed from a stored record (FX convert from the stored rate table)." },
  { id: "UPSTREAM", body: "Served from the provider without persisting — policy or write failure." },
];

export function DataLanding() {
  const live = publicLiveEndpoints();
  const surface = customerSurfaceCatalog();
  const coming = surface.filter((s) => s.status === "COMING");
  const approval = surface.filter((s) => s.status === "REQUIRES PROVIDER APPROVAL");
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-violet-300">
        Data infrastructure
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[1.05] text-white sm:text-6xl">
        One API key. Reusable normalized data.
      </h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-[#9b98a8]">
        NORO Data acquires eligible data once, stores it, and serves many customers
        while it is fresh. Authenticate with{" "}
        <code className="text-white">Authorization: Bearer noro_…</code>. Not a
        per-customer upstream proxy.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/data/console"
          className="rounded-lg bg-violet-600 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-violet-500"
        >
          Create API key
        </Link>
        <Link
          href="/data/docs"
          className="rounded-lg border border-white/12 px-5 py-2.5 text-[13px] text-white hover:bg-white/[0.04]"
        >
          Read the docs
        </Link>
        <Link
          href="/data/playground"
          className="rounded-lg border border-white/12 px-5 py-2.5 text-[13px] text-[#c4c2d0] hover:text-white"
        >
          Open playground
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

      <h2 className="mt-16 font-display text-3xl text-white">Available now</h2>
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

      <h2 className="mt-16 font-display text-3xl text-white">Call it</h2>
      <p className="mt-2 mb-6 text-[13px] text-[#9b98a8]">
        Real host, real path, real schema. Replace the key. FX convert is derived
        from the stored ECB table.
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

      <h2 className="mt-16 font-display text-3xl text-white">Credits</h2>
      <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#9b98a8]">
        Prepaid packs. No subscription required. 10,000 credits for $9, 100,000
        for $49, 1,000,000 for $299. Store hits still debit the customer; they
        avoid duplicate provider calls. Checkout currently runs in Stripe TEST
        mode.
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
            a noro_ key only. Reddit, X, Meta, and Instagram are not acquired.
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] p-5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">Coming</p>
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
