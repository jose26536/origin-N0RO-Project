import { commercialSourceCatalog } from "@/lib/noro-data/products";
import { NdBadge, NdCard } from "@/components/noro-data/ui";

export const metadata = {
  title: "NORO Data sources",
  description: "Factual availability for every NORO Data integration.",
};

function tone(state: string): "ok" | "warn" | "live" | "neutral" {
  if (state === "Available") return "ok";
  if (state === "Limited") return "live";
  if (state === "Deferred") return "warn";
  return "neutral";
}

export default function SourcesPage() {
  const sources = commercialSourceCatalog();
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--noro-accent)]">
        Sources
      </p>
      <h1 className="mt-3 font-display text-5xl text-white">What is actually live</h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--noro-text-muted)]">
        Availability is declared, not inferred from an HTTP 200. TikTok, X, Reddit,
        and Meta are never shown as Available unless a live customer path exists.
        Coverage is not fabricated.
      </p>
      <div className="mt-10 grid gap-3 md:grid-cols-2">
        {sources.map((row) => (
          <NdCard key={row.source}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-white">{row.source}</h2>
              <NdBadge tone={tone(row.state)}>{row.state}</NdBadge>
            </div>
            <p className="mt-2 text-[12px] text-[#6b7280]">{row.endpoints.join(" · ")}</p>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--noro-text-muted)]">{row.notes}</p>
            <p className="mt-3 text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
              {row.historicalTrackingAllowed ? "History allowed" : "History restricted"} ·{" "}
              {row.credentialAvailable ? "Credential present or not required" : "Credential missing"}
            </p>
          </NdCard>
        ))}
      </div>
    </main>
  );
}
