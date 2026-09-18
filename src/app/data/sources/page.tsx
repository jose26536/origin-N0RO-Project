import { OWNED_SOURCES } from "@/lib/noro-data/owned-network/sources";
import { commercialSourceCatalog } from "@/lib/noro-data/products";
import { NdCard } from "@/components/noro-data/ui";
import { SourceBadge } from "@/components/noro-data/ds";

export const metadata = {
  title: "NORO Data sources",
  description: "Declared source status, data class, and commercial/storage policy.",
};

export default function SourcesPage() {
  const commercial = commercialSourceCatalog();
  return (
    <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--noro-accent)]">
        Trust
      </p>
      <h1 className="mt-3 text-[2.4rem] font-black tracking-tight text-white">Sources</h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--noro-text-muted)]">
        GREEN sources may be used in production ingest. YELLOW is limited. RED and UNKNOWN are not
        presented as available production sources. Availability is declared, not inferred from HTTP 200.
      </p>

      <h2 className="mt-10 text-[18px] font-bold text-white">Owned company graph</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {OWNED_SOURCES.map((source) => (
          <NdCard key={source.sourceId}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-white">{source.sourceName}</h3>
                <p className="mt-1 text-[12px] text-[#6b7280]">{source.dataClasses.join(" · ")}</p>
              </div>
              <SourceBadge status={source.status} />
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--noro-text-muted)]">{source.notes}</p>
            <p className="mt-3 text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
              {source.commercialUseAllowed ? "Commercial allowed" : "Commercial restricted"} ·{" "}
              {source.storageAllowed ? "Storage allowed" : "Storage restricted"} · {source.refreshPolicy}
            </p>
          </NdCard>
        ))}
      </div>

      <h2 className="mt-12 text-[18px] font-bold text-white">Product integrations</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {commercial.map((row) => (
          <NdCard key={row.source + row.endpoints.join()}>
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-white">{row.source}</h3>
              <SourceBadge
                status={
                  row.state === "Available"
                    ? "GREEN"
                    : row.state === "Limited"
                      ? "YELLOW"
                      : row.state === "Blocked" || row.state === "Deferred"
                        ? "RED"
                        : "UNKNOWN"
                }
              />
            </div>
            <p className="mt-2 text-[12px] text-[#6b7280]">{row.endpoints.join(" · ")}</p>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--noro-text-muted)]">{row.notes}</p>
          </NdCard>
        ))}
      </div>
    </main>
  );
}
