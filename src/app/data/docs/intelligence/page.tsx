import Link from "next/link";
import { DataChrome } from "@/components/noro-data/DataChrome";
import { MCP_TOOL_CONTRACT } from "@/lib/noro-data/intelligence";

export const metadata = {
  title: "Intelligence APIs — NORO Data",
  description: "Store-first intelligence: search, trends, entities, watchlists, historical metrics.",
};

export default function IntelligenceDocs() {
  return (
    <DataChrome>
      <main className="mx-auto max-w-3xl px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Intelligence layer
        </p>
        <h1 className="mt-2 font-display text-4xl">Acquire → Store → Join → Track → Analyze → Rank</h1>
        <p className="mt-3 text-[14px] text-[#9b98a8]">
          Authorization: <code>Bearer noro_…</code>. Historical snapshots are ECB and World Bank
          only. YouTube is TTL-cached, never a derived-metrics corpus.
        </p>
        <pre className="mt-6 overflow-auto rounded-2xl bg-black p-4 font-mono text-[12px] text-emerald-200">{`curl -s https://n0ro.com/api/v1/noro-data/trends \\
  -H "Authorization: Bearer noro_…"

curl -s https://n0ro.com/api/v1/noro-data/search \\
  -H "Authorization: Bearer noro_…" \\
  -H "content-type: application/json" \\
  -d '{"query":"EUR"}'

curl -s https://n0ro.com/api/v1/noro-data/companies/search \\
  -H "Authorization: Bearer noro_…" \\
  -H "content-type: application/json" \\
  -d '{"q":"OpenAI"}'

curl -s https://n0ro.com/api/v1/noro-data/companies/ecb.europa.eu \\
  -H "Authorization: Bearer noro_…"

curl -s https://n0ro.com/api/v1/noro-data/watchlists \\
  -H "Authorization: Bearer noro_…" \\
  -H "content-type: application/json" \\
  -d '{"name":"core","targets":[{"key":"fxpair:EUR/USD","type":"fx_pair"}]}'

curl -s https://n0ro.com/api/v1/noro-data/entities/fxpair%3AEUR%2FUSD \\
  -H "Authorization: Bearer noro_…"`}</pre>
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Endpoints
        </h2>
        <ul className="mt-3 space-y-2 text-[13px] text-[#c4c2d0]">
          {[
            "/api/v1/noro-data/search",
            "/api/v1/noro-data/trends",
            "/api/v1/noro-data/entities/{id}",
            "/api/v1/noro-data/companies/search",
            "/api/v1/noro-data/companies/{domain}",
            "/api/v1/noro-data/people/search",
            "/api/v1/noro-data/leads/search",
            "/api/v1/noro-data/signals",
            "/api/v1/noro-data/topics/{topic}",
            "/api/v1/noro-data/watchlists",
            "/api/v1/noro-data/changes",
            "/api/v1/noro-data/rankings",
          ].map((p) => (
            <li key={p}>
              <code>{p}</code>
            </li>
          ))}
        </ul>
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.14em] text-violet-300">
          Future MCP tools
        </h2>
        <ul className="mt-3 space-y-2 text-[13px] text-[#9b98a8]">
          {MCP_TOOL_CONTRACT.map((t) => (
            <li key={t.name}>
              <code className="text-violet-200">{t.name}</code> → {t.rest}
            </li>
          ))}
        </ul>
        <p className="mt-10 text-[13px] text-[#6b7280]">
          <Link href="/data/docs">← All docs</Link>
        </p>
      </main>
    </DataChrome>
  );
}
