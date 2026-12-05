import { evidenceSourceCatalog, overlayProbeResults } from "@/lib/noro-data/source-evidence";
import { cachedSourceProbes } from "@/lib/noro-data/source-probe";
import { heartbeatGreenSources } from "@/lib/noro-data/owned-network/heartbeat";
import { NdCard } from "@/components/noro-data/ui";
import { brandCopy } from "@/components/n0ro/brand";

export const metadata = {
  title: "N0RO sources",
  description: "Evidence-based source status. API keys are not treated as live proof.",
};

export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  LIVE: "n-status--official",
  "ON-DEMAND": "n-status--single",
  "QUOTA LIMITED": "n-status--reported",
  "PLAN BLOCKED": "n-status--conflict",
  "PERMISSION REQUIRED": "n-status--conflict",
  "NOT PROVEN": "n-status--missing",
};

export default async function SourcesPage() {
  const [probes, heartbeat] = await Promise.all([
    cachedSourceProbes(),
    heartbeatGreenSources().catch(() => null),
  ]);
  const cards = overlayProbeResults(evidenceSourceCatalog(), probes);
  const owned = cards.filter((c) => c.group === "owned-graph");
  const rest = cards.filter((c) => c.group === "product-integration");
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
      <p className="n-eyebrow">Network · Source registry</p>
      <h1 className="n-page-title mt-2">Sources</h1>
      <p className="n-body mt-2 max-w-2xl">
        Status is from bounded live probes, not API-key presence. A present key is not proof a source is live.
        Provenance belongs on results. Green sources merge into the same canonical company graph.
      </p>
      {heartbeat ? (
        <p className="n-mono mt-4 inline-block rounded-lg border border-[var(--line-1)] bg-[var(--ink-2)] px-3 py-2 text-[11px] text-[var(--fg-3)]">
          Graph heartbeat: {heartbeat.ingested} observation(s) merged in-memory ·{" "}
          {heartbeat.canonicalCompanies.toLocaleString()} canonical companies · multi-source{" "}
          {heartbeat.multiSourceCompanies.toLocaleString()} · not persisted as a second database.
        </p>
      ) : null}
      <h2 className="n-eyebrow mt-10">Owned company graph</h2>
      <Grid cards={owned} />
      <h2 className="n-eyebrow mt-10">Product integrations</h2>
      <Grid cards={rest} />
    </main>
  );
}

function Grid({ cards }: { cards: ReturnType<typeof evidenceSourceCatalog> }) {
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      {cards.map((card) => (
        <NdCard key={card.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold">{brandCopy(card.name)}</h3>
              <p className="n-mono mt-1 text-[11px] text-[var(--fg-3)]">{card.dataClasses.join(" · ")}</p>
            </div>
            <span className={`n-status flex-none ${TONE[card.status] ?? "n-status--missing"}`}>
              {card.status}
            </span>
          </div>
          {card.contribution ? (
            <p className="mt-3 text-[13px] leading-relaxed">{brandCopy(card.contribution)}</p>
          ) : null}
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--fg-3)]">{brandCopy(card.why)}</p>
          <dl className="mt-4 grid gap-1.5 border-t border-[var(--line-1)] pt-3 text-[11.5px] text-[var(--fg-4)]">
            {card.lastSuccess ? (
              <div className="flex justify-between gap-3">
                <dt>Last success</dt>
                <dd className="text-[var(--fg-2)]">{card.lastSuccess.slice(0, 19).replace("T", " ")} UTC</dd>
              </div>
            ) : null}
            {card.costOrQuota ? (
              <div className="flex justify-between gap-3">
                <dt>Cost / quota</dt>
                <dd className="max-w-[70%] text-right text-[var(--fg-2)]">{brandCopy(card.costOrQuota)}</dd>
              </div>
            ) : null}
            {card.storagePolicy ? (
              <div className="flex justify-between gap-3">
                <dt>Storage</dt>
                <dd className="text-[var(--fg-2)]">{card.storagePolicy}</dd>
              </div>
            ) : null}
            {card.redistributionPolicy ? (
              <div className="flex justify-between gap-3">
                <dt>Redistribution</dt>
                <dd className="text-[var(--fg-2)]">{card.redistributionPolicy}</dd>
              </div>
            ) : null}
          </dl>
          {card.credentialPresent ? (
            <p className="n-mono mt-3 text-[10.5px] uppercase tracking-[0.1em] text-[var(--fg-4)]">
              Credential present · not used as live proof
            </p>
          ) : null}
        </NdCard>
      ))}
    </div>
  );
}
