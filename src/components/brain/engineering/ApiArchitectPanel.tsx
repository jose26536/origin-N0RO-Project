"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  ApiArchitectureDecision,
  EngineeringSessionPayload,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "api_style", label: "API Style" },
  { id: "versioning", label: "Versioning" },
  { id: "resources", label: "Resources" },
  { id: "pagination", label: "Pagination" },
  { id: "responses", label: "Responses" },
  { id: "security", label: "Security" },
  { id: "performance", label: "Performance" },
  { id: "events", label: "Events" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function ApiArchitectPanel({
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
  const aad = current?.apiArchitecture ?? null;
  const ready =
    current?.softwareArchitecture?.status === "approved" &&
    current?.backendArchitecture?.status === "approved" &&
    current?.databaseArchitecture?.status === "approved";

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
          title="API Architect"
          description="API style, versioning, and contract standards — no endpoints or OpenAPI generation."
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
            {aad ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !aad || aad.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !aad ||
              aad.status !== "review" ||
              aad.architectureValidation.some((v) => v.severity === "error")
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
          Approve Software, Backend, and Database Architect decisions first.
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

      {!aad ? (
        <p className="text-[14px] text-stone-500">
          Run API Architect against approved upstream packages and architecture
          decisions.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview aad={aad} /> : null}
          {section === "api_style" ? <ApiStyle aad={aad} /> : null}
          {section === "versioning" ? <Versioning aad={aad} /> : null}
          {section === "resources" ? <Resources aad={aad} /> : null}
          {section === "pagination" ? <Pagination aad={aad} /> : null}
          {section === "responses" ? <Responses aad={aad} /> : null}
          {section === "security" ? <Security aad={aad} /> : null}
          {section === "performance" ? <Performance aad={aad} /> : null}
          {section === "events" ? <Events aad={aad} /> : null}
          {section === "validation" ? <Validation aad={aad} /> : null}
          {section === "history" ? <History aad={aad} /> : null}
          {section === "export" ? <Export aad={aad} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="API Style" value={aad.apiStyle} />
        <MetricTile label="Versioning" value={aad.versioning.strategy} />
        <MetricTile label="Confidence" value={String(aad.confidence)} />
        <MetricTile label="Risk" value={String(aad.riskScore)} />
        <MetricTile label="Status" value={aad.status} />
      </div>
      <StudioCard>
        <p className="text-[18px] text-stone-50">{aad.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{aad.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List title="Tradeoffs" items={aad.tradeoffs.map((t) => `${t.topic}: ${t.benefit} / ${t.cost}`)} />
        <List title="Migration path" items={aad.migrationPath} />
        <List title="Review notes" items={aad.reviewNotes} />
      </StudioCard>
    </div>
  );
}

function ApiStyle({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {aad.styleComparison.map((row) => (
        <StudioCard key={row.style}>
          <div className="flex flex-wrap gap-2">
            <Pill>{row.style}</Pill>
            <Pill>{`score ${row.total}`}</Pill>
            {row.style === aad.apiStyle ? <Pill>selected</Pill> : null}
          </div>
          <p className="mt-3 text-[13px] text-stone-400">{row.summary}</p>
          <p className="mt-2 text-[11px] text-stone-600">
            Resource {row.criteria.resourceFit} · Query{" "}
            {row.criteria.queryFlexibility} · Realtime{" "}
            {row.criteria.realtimeFit} · S2S {row.criteria.serviceToService}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Versioning({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Strategy" value={aad.versioning.strategy} />
      <Field label="Primary" value={aad.versioning.primary} />
      <Field label="Rationale" value={aad.versioning.rationale} />
      <Field
        label="Alternatives"
        value={aad.versioning.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Resources({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={aad.resources.primary} />
      <Field label="Rationale" value={aad.resources.rationale} />
      <List title="Practices" items={aad.resources.practices} />
      <Field
        label="Alternatives"
        value={aad.resources.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Pagination({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Strategy" value={aad.pagination.strategy} />
      <Field label="Primary" value={aad.pagination.primary} />
      <Field label="Rationale" value={aad.pagination.rationale} />
      <Field
        label="Alternatives"
        value={aad.pagination.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Responses({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={aad.responses.primary} />
      <Field label="Rationale" value={aad.responses.rationale} />
      <List title="Standards" items={aad.responses.standards} />
      <Field
        label="Alternatives"
        value={aad.responses.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Security({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={aad.security.primary} />
      <Field label="Rationale" value={aad.security.rationale} />
      <List title="Controls" items={aad.security.controls} />
      <Field
        label="Alternatives"
        value={aad.security.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Performance({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={aad.performance.primary} />
      <Field label="Rationale" value={aad.performance.rationale} />
      <List title="Tactics" items={aad.performance.tactics} />
      <Field
        label="Alternatives"
        value={aad.performance.alternatives.join(", ")}
      />
      <List title="Documentation formats" items={aad.documentation.formats} />
    </StudioCard>
  );
}

function Events({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={aad.events.primary} />
      <Field label="Rationale" value={aad.events.rationale} />
      <List title="Channels" items={aad.events.channels} />
      <Field label="Alternatives" value={aad.events.alternatives.join(", ")} />
    </StudioCard>
  );
}

function Validation({ aad }: { aad: ApiArchitectureDecision }) {
  if (aad.architectureValidation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {aad.architectureValidation.map((v) => (
        <StudioCard key={v.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{v.severity}</Pill>
            <Pill>{v.type.replace(/_/g, " ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{v.summary}</p>
        </StudioCard>
      ))}
      <StudioCard>
        <List title="Risks" items={aad.risks} />
        <List title="Evidence" items={aad.evidence} />
        <List title="Dependencies" items={aad.dependencies} />
      </StudioCard>
    </div>
  );
}

function History({ aad }: { aad: ApiArchitectureDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...aad.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
      {aad.comments.length > 0 ? (
        <List title="Comments" items={aad.comments.map((c) => c.body)} />
      ) : null}
    </StudioCard>
  );
}

function Export({ aad }: { aad: ApiArchitectureDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(aad, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `api-architecture-v${aad.version}.json`;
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
