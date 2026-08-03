"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  BackendArchitectureDecision,
  EngineeringSessionPayload,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "framework", label: "Framework Comparison" },
  { id: "api", label: "API" },
  { id: "security", label: "Security" },
  { id: "jobs", label: "Jobs" },
  { id: "realtime", label: "Realtime" },
  { id: "storage", label: "Storage" },
  { id: "validation", label: "Validation" },
  { id: "risks", label: "Risks" },
  { id: "alternatives", label: "Alternatives" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function BackendArchitectPanel({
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
  const bad = current?.backendArchitecture ?? null;
  const saReady = current?.softwareArchitecture?.status === "approved";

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
          title="Backend Architect"
          description="Score-based backend framework and platform decisions — no code generation."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={
              busy ||
              !saReady ||
              (current.status !== "draft" && current.status !== "review")
            }
            onClick={onRun}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            {bad ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !bad || bad.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !bad ||
              bad.status !== "review" ||
              bad.architectureValidation.some((v) => v.severity === "error") ||
              bad.blockingIssues.length > 0
            }
            onClick={() => onTransition("approved")}
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
          >
            Approve decision
          </button>
        </div>
      </div>

      {!saReady ? (
        <div className="rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
          Approve a Software Architect decision before running Backend Architect.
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

      {!bad ? (
        <p className="text-[14px] text-stone-500">
          Run Backend Architect against approved Requirements, Use Cases, Domain
          Model, and Software Architecture.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview bad={bad} /> : null}
          {section === "framework" ? <Framework bad={bad} /> : null}
          {section === "api" ? <Api bad={bad} /> : null}
          {section === "security" ? <Security bad={bad} /> : null}
          {section === "jobs" ? <Jobs bad={bad} /> : null}
          {section === "realtime" ? <Realtime bad={bad} /> : null}
          {section === "storage" ? <Storage bad={bad} /> : null}
          {section === "validation" ? <Validation bad={bad} /> : null}
          {section === "risks" ? <Risks bad={bad} /> : null}
          {section === "alternatives" ? <Alternatives bad={bad} /> : null}
          {section === "history" ? <History bad={bad} /> : null}
          {section === "export" ? <Export bad={bad} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Framework" value={bad.framework} />
        <MetricTile label="Status" value={bad.status} />
        <MetricTile label="Confidence" value={String(bad.confidence)} />
        <MetricTile label="Risk" value={String(bad.riskScore)} />
        <MetricTile label="API" value={bad.api.style} />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Decision
        </p>
        <p className="mt-2 text-[18px] text-stone-50">{bad.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{bad.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List title="Pros" items={bad.pros} />
        <List title="Cons" items={bad.cons} />
        <List title="Migration path" items={bad.migrationPath} />
      </StudioCard>
    </div>
  );
}

function Framework({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {bad.frameworkComparison.map((row) => (
        <StudioCard key={row.framework}>
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{row.framework}</Pill>
            <Pill>{`score ${row.total}`}</Pill>
            {row.framework === bad.framework ? <Pill>selected</Pill> : null}
          </div>
          <p className="mt-3 text-[13px] text-stone-400">{row.summary}</p>
          <p className="mt-2 text-[11px] text-stone-600">
            DDD {row.criteria.dddCompatibility} · CQRS{" "}
            {row.criteria.cqrsCompatibility} · Events{" "}
            {row.criteria.eventDrivenCompatibility} · Services{" "}
            {row.criteria.microserviceReadiness} · Perf{" "}
            {row.criteria.performance}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Api({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field label="Style" value={bad.api.style} />
        <Field label="Rationale" value={bad.api.rationale} />
        <Field
          label="Alternatives"
          value={bad.api.alternatives.join(", ") || "—"}
        />
      </StudioCard>
      <StudioCard>
        <Field label="Validation strategy" value={bad.validation.primary} />
        <Field label="Rationale" value={bad.validation.rationale} />
      </StudioCard>
      <StudioCard>
        <Field label="Auth" value={bad.authentication.primary} />
        <Field label="Authz" value={bad.authorization.primary} />
      </StudioCard>
    </div>
  );
}

function Security({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <StudioCard>
      <List title="Controls" items={bad.security.controls} />
      <Field label="Rationale" value={bad.security.rationale} />
      <List title="Auth strategies" items={bad.authentication.strategies} />
      <List title="Authz models" items={bad.authorization.models} />
    </StudioCard>
  );
}

function Jobs({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Systems" value={bad.jobs.primary} />
      <Field label="Rationale" value={bad.jobs.rationale} />
      <Field
        label="Alternatives"
        value={bad.jobs.alternatives.join(", ") || "—"}
      />
    </StudioCard>
  );
}

function Realtime({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Option" value={bad.realtime.primary} />
      <Field label="Rationale" value={bad.realtime.rationale} />
      <Field label="AI services" value={bad.aiServices.primary} />
      <Field label="AI rationale" value={bad.aiServices.rationale} />
    </StudioCard>
  );
}

function Storage({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Storage" value={bad.storage.primary} />
      <Field label="Rationale" value={bad.storage.rationale} />
      <Field
        label="Alternatives"
        value={bad.storage.alternatives.join(", ") || "—"}
      />
    </StudioCard>
  );
}

function Validation({ bad }: { bad: BackendArchitectureDecision }) {
  if (bad.architectureValidation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {bad.architectureValidation.map((v) => (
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

function Risks({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field label="Risk score" value={String(bad.riskScore)} />
        <List
          title="Blocking issues"
          items={
            bad.blockingIssues.length ? bad.blockingIssues : ["None"]
          }
        />
        <List title="Review notes" items={bad.reviewNotes} />
        <List title="Dependencies" items={bad.dependencies} />
      </StudioCard>
      <StudioCard>
        <List title="Evidence" items={bad.evidence} />
      </StudioCard>
    </div>
  );
}

function Alternatives({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {bad.alternatives.map((alt) => (
        <StudioCard key={alt.framework}>
          <Pill>{`score ${alt.total}`}</Pill>
          <p className="mt-3 text-[15px] text-stone-50">{alt.framework}</p>
          <p className="mt-2 text-[13px] text-stone-400">{alt.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function History({ bad }: { bad: BackendArchitectureDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...bad.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}

function Export({ bad }: { bad: BackendArchitectureDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(bad, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backend-architecture-v${bad.version}.json`;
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
