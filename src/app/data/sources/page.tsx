import { evidenceSourceCatalog, overlayProbeResults } from "@/lib/noro-data/source-evidence";
import { cachedSourceProbes } from "@/lib/noro-data/source-probe";
import { heartbeatGreenSources } from "@/lib/noro-data/owned-network/heartbeat";
import { NdCard } from "@/components/noro-data/ui";

export const metadata = {
  title: "NORO sources",
  description: "Evidence-based source status. API keys are not treated as live proof.",
};

export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  LIVE: "text-emerald-200 border-emerald-400/30 bg-emerald-400/10",
  "ON-DEMAND": "text-sky-200 border-sky-400/30 bg-sky-400/10",
  "QUOTA LIMITED": "text-amber-200 border-amber-400/30 bg-amber-400/10",
  "PLAN BLOCKED": "text-rose-200 border-rose-400/30 bg-rose-400/10",
  "PERMISSION REQUIRED": "text-rose-200 border-rose-400/30 bg-rose-400/10",
  "NOT PROVEN": "text-[#9b98a8] border-white/10",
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
    <main className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c4b5fd]">Network</p>
      <h1 className="mt-3 text-[2.2rem] font-black text-white">Sources</h1>
      <p className="mt-3 max-w-2xl text-[14px] text-[#9b98a8]">
        Status is from bounded live probes, not API-key presence. A present key is not proof a source is live.
        Provenance belongs on results. Green sources merge into the same canonical company graph.
      </p>
      {heartbeat ? (
        <p className="mt-3 text-[12px] text-[#6b7280]">
          Graph heartbeat: {heartbeat.ingested} observation(s) merged in-memory ·{" "}
          {heartbeat.canonicalCompanies.toLocaleString()} canonical companies · multi-source{" "}
          {heartbeat.multiSourceCompanies.toLocaleString()} · not persisted as a second database.
        </p>
      ) : null}
      <h2 className="mt-10 text-[16px] font-semibold text-white">Owned company graph</h2>
      <Grid cards={owned} />
      <h2 className="mt-10 text-[16px] font-semibold text-white">Product integrations</h2>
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
              <h3 className="text-[16px] font-semibold text-white">{card.name}</h3>
              <p className="mt-1 text-[12px] text-[#6b7280]">{card.dataClasses.join(" · ")}</p>
            </div>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${TONE[card.status]}`}>
              {card.status}
            </span>
          </div>
          {card.contribution ? (
            <p className="mt-3 text-[13px] leading-relaxed text-white">{card.contribution}</p>
          ) : null}
          <p className="mt-3 text-[13px] leading-relaxed text-[#9b98a8]">{card.why}</p>
          <dl className="mt-3 grid gap-1 text-[11px] text-[#6b7280]">
            {card.lastSuccess ? (
              <div className="flex justify-between gap-3">
                <dt>Last success</dt>
                <dd className="text-[#c4c2d0]">{card.lastSuccess.slice(0, 19).replace("T", " ")} UTC</dd>
              </div>
            ) : null}
            {card.costOrQuota ? (
              <div className="flex justify-between gap-3">
                <dt>Cost / quota</dt>
                <dd className="max-w-[70%] text-right text-[#c4c2d0]">{card.costOrQuota}</dd>
              </div>
            ) : null}
            {card.storagePolicy ? (
              <div className="flex justify-between gap-3">
                <dt>Storage</dt>
                <dd className="text-[#c4c2d0]">{card.storagePolicy}</dd>
              </div>
            ) : null}
            {card.redistributionPolicy ? (
              <div className="flex justify-between gap-3">
                <dt>Redistribution</dt>
                <dd className="text-[#c4c2d0]">{card.redistributionPolicy}</dd>
              </div>
            ) : null}
          </dl>
          {card.credentialPresent ? (
            <p className="mt-2 text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
              Credential present · not used as live proof
            </p>
          ) : null}
        </NdCard>
      ))}
    </div>
  );
}
