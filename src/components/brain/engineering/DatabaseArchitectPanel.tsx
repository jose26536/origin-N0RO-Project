"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  DatabaseArchitectureDecision,
  EngineeringSessionPayload,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "database", label: "Database" },
  { id: "orm", label: "ORM" },
  { id: "cache", label: "Cache" },
  { id: "search", label: "Search" },
  { id: "indexes", label: "Indexes" },
  { id: "storage", label: "Storage" },
  { id: "validation", label: "Validation" },
  { id: "risks", label: "Risks" },
  { id: "alternatives", label: "Alternatives" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function DatabaseArchitectPanel({
  current,
  busy,
  onRun,
  onTransition,
}: {
  current: EngineeringSessionPayload | null;
  busy: boolean;
  onRun: () => void;
  onTransition: (to: "review" | "approved") => void;
}) {
  const [section, setSection] = useState<SectionId>("overview");
  const dad = current?.databaseArchitecture ?? null;
  const ready =
    current?.softwareArchitecture?.status === "approved" &&
    current?.backendArchitecture?.status === "approved";

  if (!current) {
    return (
      <p className="text-[14px] text-stone-500">
        Open an Engineering Session first.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PanelTitle
          eyebrow="Architect"
          title="Database Architect"
          description="Database, ORM, cache, and search decisions — no SQL or schema generation."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={
              busy ||
              !ready ||
              (current.status !== "draft" && current.status !== "review")
            }
            onClick={onRun}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            {dad ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !dad || dad.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !dad ||
              dad.status !== "review" ||
              dad.architectureValidation.some((v) => v.severity === "error")
            }
            onClick={() => onTransition("approved")}
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
          >
            Approve decision
          </button>
        </div>
      </div>

      {!ready ? (
        <div className="rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
          Approve Software Architect and Backend Architect decisions first.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`rounded-full px-3 py-1.5 text-[12px] transition ${
              section === item.id
                ? "bg-white/[0.08] text-stone-50"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!dad ? (
        <p className="text-[14px] text-stone-500">
          Run Database Architect against approved upstream packages and
          architecture decisions.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview dad={dad} /> : null}
          {section === "database" ? <Database dad={dad} /> : null}
          {section === "orm" ? <Orm dad={dad} /> : null}
          {section === "cache" ? <Cache dad={dad} /> : null}
          {section === "search" ? <Search dad={dad} /> : null}
          {section === "indexes" ? <Indexes dad={dad} /> : null}
          {section === "storage" ? <Storage dad={dad} /> : null}
          {section === "validation" ? <Validation dad={dad} /> : null}
          {section === "risks" ? <Risks dad={dad} /> : null}
          {section === "alternatives" ? <Alternatives dad={dad} /> : null}
          {section === "history" ? <History dad={dad} /> : null}
          {section === "export" ? <Export dad={dad} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Database" value={dad.database} />
        <MetricTile label="ORM" value={dad.orm.choice} />
        <MetricTile label="Confidence" value={String(dad.confidence)} />
        <MetricTile label="Risk" value={String(dad.riskScore)} />
        <MetricTile label="Status" value={dad.status} />
      </div>
      <StudioCard>
        <p className="text-[18px] text-stone-50">{dad.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{dad.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List title="Data strategy" items={dad.dataStrategy.tactics} />
        <Field label="Migration" value={dad.migrationStrategy.primary} />
      </StudioCard>
    </div>
  );
}

function Database({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {dad.databaseComparison.map((row) => (
        <StudioCard key={row.database}>
          <div className="flex flex-wrap gap-2">
            <Pill>{row.database}</Pill>
            <Pill>{`score ${row.total}`}</Pill>
            {row.database === dad.database ? <Pill>selected</Pill> : null}
          </div>
          <p className="mt-3 text-[13px] text-stone-400">{row.summary}</p>
          <p className="mt-2 text-[11px] text-stone-600">
            ACID {row.criteria.acid} · Joins {row.criteria.joins} · Scale{" "}
            {row.criteria.horizontalScaling} · Perf {row.criteria.performance}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Orm({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Choice" value={dad.orm.choice} />
      <Field label="Rationale" value={dad.orm.rationale} />
      <Field label="Alternatives" value={dad.orm.alternatives.join(", ")} />
    </StudioCard>
  );
}

function Cache({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Choice" value={dad.cache.choice} />
      <Field label="Rationale" value={dad.cache.rationale} />
      <Field label="Alternatives" value={dad.cache.alternatives.join(", ")} />
    </StudioCard>
  );
}

function Search({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Choice" value={dad.search.choice} />
      <Field label="Rationale" value={dad.search.rationale} />
      <Field label="Alternatives" value={dad.search.alternatives.join(", ")} />
    </StudioCard>
  );
}

function Indexes({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <List title="Index strategy" items={dad.indexStrategy.indexes} />
      <Field label="Rationale" value={dad.indexStrategy.rationale} />
    </StudioCard>
  );
}

function Storage({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field label="Storage strategy" value={dad.storageStrategy.primary} />
        <Field label="Rationale" value={dad.storageStrategy.rationale} />
      </StudioCard>
      <StudioCard>
        <Field
          label="Migration strategy"
          value={dad.migrationStrategy.primary}
        />
        <Field label="Rationale" value={dad.migrationStrategy.rationale} />
      </StudioCard>
    </div>
  );
}

function Validation({ dad }: { dad: DatabaseArchitectureDecision }) {
  if (dad.architectureValidation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {dad.architectureValidation.map((v) => (
        <StudioCard key={v.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{v.severity}</Pill>
            <Pill>{v.type.replace(/_/g, " ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{v.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Risks({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Risk score" value={String(dad.riskScore)} />
      <List title="Risk analysis" items={dad.riskAnalysis} />
      <List title="Review notes" items={dad.reviewNotes} />
      <List title="Evidence" items={dad.evidence} />
      <List title="Dependencies" items={dad.dependencies} />
    </StudioCard>
  );
}

function Alternatives({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {dad.alternatives.map((alt) => (
        <StudioCard key={alt.database}>
          <Pill>{`score ${alt.total}`}</Pill>
          <p className="mt-3 text-[15px] text-stone-50">{alt.database}</p>
          <p className="mt-2 text-[13px] text-stone-400">{alt.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function History({ dad }: { dad: DatabaseArchitectureDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...dad.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}

function Export({ dad }: { dad: DatabaseArchitectureDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(dad, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `database-architecture-v${dad.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button
      type="button"
      onClick={download}
      className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
    >
      Export decision JSON
    </button>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4 first:mt-0">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {title}
      </p>
      <ul className="mt-2 space-y-1">
        {items.map((item) => (
          <li key={item} className="text-[13px] text-stone-400">
            — {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3 first:mt-0">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 text-[13px] text-stone-300">{value}</p>
    </div>
  );
}

function Pill({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] capitalize text-stone-300 ring-1 ring-white/10">
      {children}
    </span>
  );
}
