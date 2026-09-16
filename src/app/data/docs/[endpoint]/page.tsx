import Link from "next/link";
import { notFound } from "next/navigation";
import { CAPABILITIES, publicLiveEndpoints } from "@/lib/noro-data/catalog";

export function generateStaticParams() {
  return publicLiveEndpoints().map((c) => ({ endpoint: c.id }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ endpoint: string }>;
}) {
  const { endpoint } = await params;
  const spec = CAPABILITIES.find((c) => c.id === endpoint);
  return {
    title: spec ? `${spec.id} — NORO Data` : "NORO Data",
    description: spec?.summary,
  };
}

export default async function EndpointDoc({
  params,
}: {
  params: Promise<{ endpoint: string }>;
}) {
  const { endpoint } = await params;

  const spec = publicLiveEndpoints().find((c) => c.id === endpoint);
  if (!spec) notFound();

  const sample =
    spec.id === "fx.convert"
      ? '{ "base": "EUR", "quote": "USD", "amount": 10 }'
      : spec.id === "geo.lookup"
        ? '{ "ip": "1.1.1.1" }'
        : spec.id.startsWith("web.")
          ? '{ "url": "https://example.com" }'
          : spec.id === "content.search"
            ? '{ "q": "EUR", "sources": "web,fx" }'
            : spec.id === "entity.profile"
              ? '{ "q": "Euro" }'
              : spec.id === "market.indicator"
                ? '{ "indicator": "SP.POP.TOTL", "country": "WLD" }'
                : spec.id === "search.multi"
                  ? '{ "query": "Euro", "sources": ["auto"] }'
                  : spec.id === "companies.search" || spec.id === "leads.search"
                    ? '{ "q": "OpenAI" }'
                    : spec.id === "companies.profile"
                      ? '{ "domain": "openai.com" }'
                      : spec.id === "people.search"
                        ? '{ "q": "Satya Nadella", "company": "Microsoft" }'
                : '{ "base": "EUR" }';

  const host =
    (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "https://n0ro.com")
      .replace(/\/$/, "") || "https://n0ro.com";
  const path = `/api/v1/noro-data/${spec.category}/${spec.action}`;
  const curl = `curl -sS ${host}${path} \\\n  -H "Authorization: Bearer noro_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${sample}'`;
  const js = `const res = await fetch("${host}${path}", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer noro_YOUR_KEY",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify(${sample}),\n});\nconsole.log(await res.json());`;
  const py =
    spec.category === "web"
      ? `import requests\n\nr = requests.post(\n  "${host}${path}",\n  headers={"Authorization": "Bearer noro_YOUR_KEY"},\n  json={"url": "https://example.com"},\n)\nprint(r.json())`
      : `import requests\n\nr = requests.post(\n  "${host}${path}",\n  headers={"Authorization": "Bearer noro_YOUR_KEY"},\n  json=${sample},\n)\nprint(r.json())`;

  const origin =
    spec.id === "fx.convert"
      ? "DERIVED from the stored FX table (STORE_HIT on the rates record, REFRESH if missing)."
      : spec.id.startsWith("web.")
        ? "STORE_HIT within 300s TTL. REFRESH on miss. Not a redistributable corpus."
        : spec.id.startsWith("fx.")
          ? "STORE_HIT while the ECB table is fresh. REFRESH acquires once for all customers."
          : spec.id === "entity.profile"
            ? "STORE_HIT within 24h. REFRESH acquires Wikidata CC0. Attribution: Wikidata, CC0."
            : spec.id === "market.indicator"
              ? "STORE_HIT within 24h. REFRESH acquires World Bank Open Data (CC BY 4.0)."
          : spec.id === "search.multi"
            ? "Universal store-first search. AUTO uses entity plus YouTube/FX/web when safe. Deferred networks are listed, not fabricated."
            : spec.id === "companies.search"
              ? "STORE_HIT on a fresh discovery record. REFRESH runs customer-funded provider search only after prepaid credits are reserved. Apollo plan_blocked is returned honestly."
              : spec.id === "companies.profile"
                ? "STORE_HIT serves a reusable stored profile with $0 provider COGS. On miss, NORO estimates collect cost, reserves prepaid credits, then calls Coresignal. Insufficient balance returns 402 and does not call the provider."
                : spec.id === "people.search" || spec.id === "leads.search"
                  ? "Store-first people/lead join. Contact enrichment is on demand and customer-funded. Not a bulk dump."
          : "SEARCH over stored NORO records. YouTube is acquired only when requested and configured.";

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <Link href="/data/docs" className="text-[12px] text-[#9b98a8]">
        ← All endpoints
      </Link>
      <h1 className="mt-4 font-display text-4xl">
        {spec.category}/{spec.action}
      </h1>
      <p className="mt-3 text-[15px] text-[#9b98a8]">{spec.summary}</p>
      <dl className="mt-8 grid grid-cols-2 gap-3 text-[13px]">
        <Fact label="Method" value="POST" />
        <Fact label="Path" value={path} />
        <Fact label="Credits" value={String(spec.credits)} />
        <Fact label="Rate limit" value={`${spec.rateLimitPerMinute}/min`} />
        <Fact label="Policy" value={spec.legal} />
        <Fact
          label="Store"
          value={spec.commerciallyRedistributable ? "Reusable" : "TTL cache"}
        />
      </dl>
      <p className="mt-6 text-[13px] leading-relaxed text-[#9b98a8]">{spec.legalNote}</p>
      <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        Origin
      </h2>
      <p className="mt-3 text-[13px] text-[#9b98a8]">{origin}</p>
      <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        Parameters
      </h2>
      <pre className="mt-3 overflow-auto rounded-xl bg-black p-4 font-mono text-[12px] text-emerald-200">
        {`POST ${path}\n${sample}`}
      </pre>
      <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        cURL
      </h2>
      <pre className="mt-3 overflow-auto rounded-xl bg-black p-4 font-mono text-[12px] text-emerald-200">
        {curl}
      </pre>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        JavaScript
      </h2>
      <pre className="mt-3 overflow-auto rounded-xl bg-black p-4 font-mono text-[12px] text-emerald-200">
        {js}
      </pre>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        Python
      </h2>
      <pre className="mt-3 overflow-auto rounded-xl bg-black p-4 font-mono text-[12px] text-emerald-200">
        {py}
      </pre>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
        Errors
      </h2>
      <p className="mt-3 text-[13px] text-[#9b98a8]">
        unauthorized, insufficient_credits, rate_limited, payload_too_large, and
        provider errors with <code>fabricated: false</code>.
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] p-3">
      <dt className="text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">{label}</dt>
      <dd className="mt-1">{value}</dd>
    </div>
  );
}
