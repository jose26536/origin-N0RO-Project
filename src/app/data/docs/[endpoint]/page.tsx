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
    title: spec ? `${spec.id} — N0RO Data` : "N0RO Data",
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
                ? "STORE_HIT serves a reusable stored profile with $0 provider COGS. On miss, N0RO estimates collect cost, reserves prepaid credits, then calls Coresignal. Insufficient balance returns 402 and does not call the provider."
                : spec.id === "people.search" || spec.id === "leads.search"
                  ? "Store-first people/lead join. Contact enrichment is on demand and customer-funded. Not a bulk dump."
          : "SEARCH over stored N0RO records. YouTube is acquired only when requested and configured.";

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 py-8 sm:px-8">
      <Link href="/data/docs" className="text-[12px] text-[var(--fg-3)]">
        ← All endpoints
      </Link>
      <h1 className="n-h1 mt-3">
        {spec.category}/{spec.action}
      </h1>
      <p className="mt-3 text-[16px] text-[var(--fg-3)]">{spec.summary}</p>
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
      <p className="mt-6 text-[13px] leading-relaxed text-[var(--fg-3)]">{spec.legalNote}</p>
      <h2 className="n-eyebrow mt-12">
        Origin
      </h2>
      <p className="mt-3 text-[13px] text-[var(--fg-3)]">{origin}</p>
      <h2 className="n-eyebrow mt-12">
        Parameters
      </h2>
      <pre className="n-code mt-3 overflow-auto">
        {`POST ${path}\n${sample}`}
      </pre>
      <h2 className="n-eyebrow mt-12">
        cURL
      </h2>
      <pre className="n-code mt-3 overflow-auto">
        {curl}
      </pre>
      <h2 className="n-eyebrow mt-10">
        JavaScript
      </h2>
      <pre className="n-code mt-3 overflow-auto">
        {js}
      </pre>
      <h2 className="n-eyebrow mt-10">
        Python
      </h2>
      <pre className="n-code mt-3 overflow-auto">
        {py}
      </pre>
      <h2 className="n-eyebrow mt-10">
        Errors
      </h2>
      <p className="mt-3 text-[13px] text-[var(--fg-3)]">
        unauthorized, insufficient_credits, rate_limited, payload_too_large, and
        provider errors with <code>fabricated: false</code>.
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
      <dt className="text-[12px] uppercase tracking-[0.12em] text-[var(--fg-4)]">{label}</dt>
      <dd className="mt-1">{value}</dd>
    </div>
  );
}
