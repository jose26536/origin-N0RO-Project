"use client";

import { useMemo, useState } from "react";
import type { CapabilitySpec } from "@/lib/noro-data/types";
import { NdButton, NdCard, NdCode, NdEmpty } from "@/components/noro-data/ui";

function defaultInput(id: string) {
  if (id === "fx.convert") return '{\n  "base": "EUR",\n  "quote": "USD",\n  "amount": 10\n}';
  if (id === "web.extract" || id === "web.metadata") return '{\n  "url": "https://example.com"\n}';
  if (id === "entity.profile") return '{\n  "q": "Euro"\n}';
  if (id === "market.indicator") return '{\n  "indicator": "SP.POP.TOTL",\n  "country": "WLD"\n}';
  if (id === "content.search") return '{\n  "q": "Euro",\n  "sources": "web,fx"\n}';
  if (id === "search.multi") return '{\n  "query": "EUR",\n  "sources": ["auto"]\n}';
  if (id === "companies.search") return '{\n  "q": "OpenAI"\n}';
  if (id === "companies.profile") return '{\n  "domain": "openai.com"\n}';
  if (id === "people.search") return '{\n  "q": "Satya Nadella",\n  "company": "Microsoft"\n}';
  if (id === "leads.search") return '{\n  "q": "OpenAI"\n}';
  return '{\n  "base": "EUR"\n}';
}

export function PlaygroundPanel({
  capabilities,
  busy,
  onRun,
}: {
  capabilities: CapabilitySpec[];
  busy?: boolean;
  onRun: (opts: {
    category: string;
    endpointAction: string;
    input: Record<string, unknown>;
  }) => Promise<{
    status?: number;
    latencyMs?: number;
    result: Record<string, unknown>;
  }>;
}) {
  const live = capabilities;
  const [endpoint, setEndpoint] = useState(live[0]?.id ?? "fx.latest");
  const spec = useMemo(
    () => live.find((c) => c.id === endpoint) ?? live[0],
    [endpoint, live],
  );
  const [input, setInput] = useState(defaultInput(endpoint));
  const [out, setOut] = useState<string>("");
  const [meta, setMeta] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!spec) return;
    setError(null);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(input) as Record<string, unknown>;
    } catch {
      setError("Input must be a JSON object.");
      return;
    }
    const started = performance.now();
    const res = await onRun({
      category: spec.category,
      endpointAction: spec.action,
      input: parsed,
    });
    const latency = res.latencyMs ?? Math.round(performance.now() - started);
    const result = res.result;
    const ok = result.ok === true;
    const origin = (result.meta as { origin?: string } | undefined)?.origin;
    const credits = (result.meta as { creditsCharged?: number } | undefined)?.creditsCharged;
    setMeta(
      `HTTP ${res.status ?? (ok ? 200 : 400)} · ${latency} ms · origin ${origin ?? "—"} · credits ${credits ?? 0}`,
    );
    setOut(JSON.stringify(result, null, 2));
  }

  if (!spec) {
    return <NdEmpty title="No endpoints" body="No live N0RO Data endpoints are enabled." />;
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0 lg:pb-0" role="group" aria-label="Endpoints">
        {live.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setEndpoint(c.id);
              setInput(defaultInput(c.id));
              setOut("");
              setMeta("");
            }}
            aria-pressed={endpoint === c.id}
            className={`block min-h-10 flex-none whitespace-nowrap rounded-lg border px-3 py-2 text-left text-[13px] lg:w-full ${
              endpoint === c.id ? "border-[var(--line-3)] bg-white/[0.06] text-[var(--fg-1)]" : "border-transparent text-[var(--fg-3)] hover:bg-white/[0.04] hover:text-[var(--fg-1)]"
            }`}
          >
            {c.category}/{c.action}
            <span className="mt-0.5 block text-[12px] tabular-nums text-[var(--fg-3)]">{c.credits} cr</span>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        <NdCard className="p-4">
          <p className="text-[12px] text-[var(--fg-3)]">{spec.summary}</p>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="mt-3 h-36 w-full rounded-lg border border-white/10 bg-black p-3 font-mono text-[12px] text-emerald-200 outline-none focus:border-violet-400/70"
            spellCheck={false}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <NdButton type="button" onClick={() => void run()} disabled={busy}>
              {busy ? "Running…" : "Run request"}
            </NdButton>
            {out ? (
              <NdButton
                type="button"
                variant="secondary"
                onClick={() => void navigator.clipboard.writeText(out)}
              >
                Copy response
              </NdButton>
            ) : null}
          </div>
          {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
        </NdCard>
        {meta ? <p className="text-[12px] text-[var(--fg-3)]">{meta}</p> : null}
        {out ? <NdCode>{out}</NdCode> : <NdEmpty title="No response yet" body="Run a request against production with your session key." />}
      </div>
    </div>
  );
}
