"use client";

import { ConfidenceBadge, FreshnessBadge, GraphPanel, HistoryTimeline } from "./ds";
import { NdTabs } from "./ui";
import { useState } from "react";

export type CompanyDetail = {
  id: string;
  name: string;
  domain?: string | null;
  website?: string | null;
  country?: string | null;
  industry?: string | null;
  companyClass?: string | null;
  confidence?: number | null;
  sourceCount?: number | null;
  lastVerifiedAt?: string | null;
  sources?: string[];
  identifiers?: Record<string, string>;
  topics?: string[];
  description?: string | null;
  changes?: Array<{ id: string; at: string; title: string; detail?: string }>;
  signals?: Array<{ id: string; kind: string; value?: number | null }>;
};

export function CompanyProfile({
  company,
}: {
  company: CompanyDetail;
}) {
  const [tab, setTab] = useState("Overview");
  const edges = [
    company.domain ? { id: "domain", label: company.domain, rel: "Domain" } : null,
    company.industry ? { id: "industry", label: company.industry, rel: "Industry" } : null,
    company.country ? { id: "location", label: company.country, rel: "Location" } : null,
    ...(company.topics ?? []).slice(0, 6).map((topic) => ({
      id: `topic:${topic}`,
      label: topic,
      rel: "Topic",
    })),
    ...(company.sources ?? []).map((source) => ({
      id: `src:${source}`,
      label: source,
      rel: "Source",
    })),
  ].filter(Boolean) as Array<{ id: string; label: string; rel: string }>;

  const tabs = ["Overview", "Graph", "History", "Signals", "Sources"].filter((name) => {
    if (name === "History") return (company.changes ?? []).length > 0;
    if (name === "Signals") return (company.signals ?? []).length > 0;
    return true;
  });

  return (
    <section className="rounded-xl border border-white/8 bg-[#0e1118] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[12px] uppercase tracking-[0.16em] text-[var(--noro-accent)]">
            Canonical company
          </p>
          <h2 className="mt-1 text-[24px] font-semibold text-white">{company.name}</h2>
          <p className="mt-1 font-mono text-[12px] text-[var(--fg-4)]">{company.id}</p>
          <p className="mt-3 text-[13px] text-[var(--fg-2)]">
            {[company.domain, company.country, company.industry, company.companyClass].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-[12px] text-[var(--fg-3)]">
          <span>
            Confidence <ConfidenceBadge value={company.confidence} />
          </span>
          <span>Sources {company.sourceCount ?? company.sources?.length ?? 0}</span>
          <span>
            Last verified <FreshnessBadge value={company.lastVerifiedAt} />
          </span>
        </div>
      </div>

      <div className="mt-5">
        <NdTabs tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {tab === "Overview" ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Field label="Website" value={company.website || company.domain || "Not stored"} />
          <Field label="Class" value={company.companyClass || "Not stored"} />
          <Field
            label="Identifiers"
            value={
              company.identifiers && Object.keys(company.identifiers).length
                ? Object.entries(company.identifiers)
                    .map(([k, v]) => `${k}:${v}`)
                    .join(" · ")
                : "None stored"
            }
          />
          <Field label="Description" value={company.description || "No stored description"} />
        </div>
      ) : null}

      {tab === "Graph" ? (
        <div className="mt-5">
          <GraphPanel center={company.name} edges={edges} />
        </div>
      ) : null}

      {tab === "History" ? (
        <div className="mt-5">
          <HistoryTimeline events={company.changes ?? []} />
        </div>
      ) : null}

      {tab === "Signals" ? (
        <ul className="mt-5 space-y-2 text-[13px]">
          {(company.signals ?? []).map((signal) => (
            <li key={signal.id} className="flex justify-between gap-3 border-b border-white/[0.04] py-2">
              <span className="text-white">{signal.kind}</span>
              <span className="font-mono text-[var(--fg-3)]">
                {signal.value == null ? "—" : signal.value.toLocaleString("en-US")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {tab === "Sources" ? (
        <ul className="mt-5 space-y-2">
          {(company.sources ?? []).length ? (
            (company.sources ?? []).map((source) => (
              <li key={source} className="text-[13px] text-white">
                {source}
              </li>
            ))
          ) : (
            <p className="text-[13px] text-[var(--fg-3)]">No source provenance on this record.</p>
          )}
        </ul>
      ) : null}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/8 px-3 py-3">
      <p className="text-[12px] uppercase tracking-[0.12em] text-[var(--fg-4)]">{label}</p>
      <p className="mt-1 text-[13px] text-white">{value}</p>
    </div>
  );
}
