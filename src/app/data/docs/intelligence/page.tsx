import Link from "next/link";
import { MCP_TOOL_CONTRACT } from "@/lib/noro-data/intelligence";

export const metadata = {
  title: "Intelligence APIs — N0RO Data",
  description: "Store-first intelligence: search, trends, entities, watchlists, historical metrics.",
};

export default function IntelligenceDocs() {
  return (
    <main className="mx-auto w-full max-w-[880px] px-4 py-8 sm:px-8">
        <p className="n-eyebrow">API · Docs</p>
        <h1 className="n-page-title mt-2">Intelligence API</h1>
        <p className="n-mono mt-2 text-[13px] text-[var(--fg-2)]">Acquire → Store → Join → Track → Analyze → Rank</p>
        <p className="mt-3 text-[14px] text-[var(--fg-3)]">
          Authorization: <code>Bearer noro_…</code>. Historical snapshots are ECB and World Bank
          only. YouTube is TTL-cached, never a derived-metrics corpus.
        </p>
        <pre className="n-code mt-6 overflow-auto">{`curl -s https://n0ro.com/api/v1/noro-data/trends \\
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
        <h2 className="n-eyebrow mt-12">
          Endpoints
        </h2>
        <ul className="mt-3 space-y-2 text-[13px] text-[var(--fg-2)]">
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
        <h2 className="n-eyebrow mt-12">
          Future MCP tools
        </h2>
        <ul className="mt-3 space-y-2 text-[13px] text-[var(--fg-3)]">
          {MCP_TOOL_CONTRACT.map((t) => (
            <li key={t.name}>
              <code className="n-link">{t.name}</code> → {t.rest}
            </li>
          ))}
        </ul>
        <p className="mt-10 text-[13px] text-[var(--fg-4)]">
          <Link href="/data/docs">← All docs</Link>
        </p>
      </main>
  );
}
