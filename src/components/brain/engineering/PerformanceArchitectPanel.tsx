"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  EngineeringSessionPayload,
  PerformanceArchitectureDecision,
  ScalabilityArchitectureDecision,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "capacity", label: "Capacity" },
  { id: "latency", label: "Latency" },
  { id: "bottlenecks", label: "Bottlenecks" },
  { id: "cache", label: "Cache" },
  { id: "queues", label: "Queues" },
  { id: "scaling", label: "Scaling" },
  { id: "cost", label: "Cost" },
  { id: "resilience", label: "Resilience" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function PerformanceArchitectPanel({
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
  const perf = current?.performanceArchitecture ?? null;
  const scale = current?.scalabilityArchitecture ?? null;
  const ready =
    current?.softwareArchitecture?.status === "approved" &&
    current?.backendArchitecture?.status === "approved" &&
    current?.databaseArchitecture?.status === "approved" &&
    current?.apiArchitecture?.status === "approved" &&
    current?.securityArchitecture?.status === "approved";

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
          title="Performance Architect"
          description="Capacity, latency, and scale simulations — no infra deploy or cache config."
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
            {perf ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !perf || !scale || perf.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !perf ||
              !scale ||
              perf.status !== "review" ||
              perf.architectureValidation.some((v) => v.severity === "error")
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
          Approve Software, Backend, Database, API, and Security Architect
          decisions first.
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

      {!perf || !scale ? (
        <p className="text-[14px] text-stone-500">
          Run Performance & Scalability Architect against approved upstream
          packages and architecture decisions.
        </p>
      ) : (
        <>
          {section === "overview" ? (
            <Overview perf={perf} scale={scale} />
          ) : null}
          {section === "capacity" ? <Capacity perf={perf} /> : null}
          {section === "latency" ? <Latency perf={perf} /> : null}
          {section === "bottlenecks" ? <Bottlenecks perf={perf} /> : null}
          {section === "cache" ? <Cache perf={perf} /> : null}
          {section === "queues" ? <Queues scale={scale} /> : null}
          {section === "scaling" ? <Scaling scale={scale} /> : null}
          {section === "cost" ? <Cost perf={perf} /> : null}
          {section === "resilience" ? <Resilience perf={perf} /> : null}
          {section === "validation" ? <Validation perf={perf} /> : null}
          {section === "history" ? (
            <History perf={perf} scale={scale} />
          ) : null}
          {section === "export" ? <Export perf={perf} scale={scale} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({
  perf,
  scale,
}: {
  perf: PerformanceArchitectureDecision;
  scale: ScalabilityArchitectureDecision;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Peak RPS" value={String(perf.capacity.requestsPerSecond)} />
        <MetricTile label="API latency" value={`${perf.latency.apiMs}ms`} />
        <MetricTile label="Confidence" value={String(perf.confidence)} />
        <MetricTile label="Risk" value={String(perf.riskScore)} />
        <MetricTile label="Status" value={perf.status} />
      </div>
      <StudioCard>
        <p className="text-[18px] text-stone-50">{perf.decision}</p>
        <p className="mt-2 text-[14px] text-stone-300">{scale.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{perf.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List
          title="Tradeoffs"
          items={perf.tradeoffs.map(
            (t) => `${t.topic}: ${t.benefit} / ${t.cost}`,
          )}
        />
        <List title="Migration path" items={perf.migrationPath} />
      </StudioCard>
    </div>
  );
}

function Capacity({ perf }: { perf: PerformanceArchitectureDecision }) {
  const c = perf.capacity;
  return (
    <StudioCard>
      <Field label="Summary" value={c.summary} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <MetricTile label="Daily users" value={String(c.dailyUsers)} />
        <MetricTile label="Monthly users" value={String(c.monthlyUsers)} />
        <MetricTile label="Concurrent" value={String(c.concurrentUsers)} />
        <MetricTile label="Peak requests" value={String(c.peakRequests)} />
        <MetricTile label="Peak reads" value={String(c.peakReads)} />
        <MetricTile label="Peak writes" value={String(c.peakWrites)} />
        <MetricTile label="RPS" value={String(c.requestsPerSecond)} />
        <MetricTile label="TPS" value={String(c.transactionsPerSecond)} />
        <MetricTile
          label="Storage GB/mo"
          value={String(c.storageGrowthGbPerMonth)}
        />
      </div>
      <List title="Assumptions" items={c.assumptions} />
    </StudioCard>
  );
}

function Latency({ perf }: { perf: PerformanceArchitectureDecision }) {
  const l = perf.latency;
  return (
    <StudioCard>
      <Field label="Summary" value={l.summary} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="API" value={`${l.apiMs}ms`} />
        <MetricTile label="Database" value={`${l.databaseMs}ms`} />
        <MetricTile label="Cache" value={`${l.cacheMs}ms`} />
        <MetricTile label="Queue" value={`${l.queueMs}ms`} />
        <MetricTile label="Realtime" value={`${l.realtimeMs}ms`} />
        <MetricTile label="Cold start" value={`${l.coldStartMs}ms`} />
        <MetricTile label="AI inference" value={`${l.aiInferenceMs}ms`} />
      </div>
    </StudioCard>
  );
}

function Bottlenecks({ perf }: { perf: PerformanceArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {perf.bottlenecks.map((b) => (
        <StudioCard key={b.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{b.severity}</Pill>
            <Pill>{b.area}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{b.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Cache({ perf }: { perf: PerformanceArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={perf.cache.primary} />
      <Field label="Rationale" value={perf.cache.rationale} />
      <List title="Options" items={perf.cache.options} />
      <Field label="Invalidation" value={perf.cache.invalidation} />
      <Field label="TTL strategy" value={perf.cache.ttlStrategy} />
    </StudioCard>
  );
}

function Queues({ scale }: { scale: ScalabilityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={scale.queues.primary} />
      <Field label="Rationale" value={scale.queues.rationale} />
      <List title="Options" items={scale.queues.options} />
      <Field label="Retry policy" value={scale.queues.retryPolicy} />
      <Field label="Dead letter" value={scale.queues.deadLetter} />
    </StudioCard>
  );
}

function Scaling({ scale }: { scale: ScalabilityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={scale.scaling.primary} />
      <Field label="Rationale" value={scale.scaling.rationale} />
      <List title="Strategies" items={scale.scaling.strategies} />
      <List title="Migration path" items={scale.migrationPath} />
    </StudioCard>
  );
}

function Cost({ perf }: { perf: PerformanceArchitectureDecision }) {
  const c = perf.cost;
  return (
    <StudioCard>
      <Field label="Summary" value={c.summary} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Monthly total" value={`$${c.monthlyTotal}`} />
        <MetricTile label="Infra" value={`$${c.infrastructure}`} />
        <MetricTile label="Database" value={`$${c.database}`} />
        <MetricTile label="Cache" value={`$${c.cache}`} />
        <MetricTile label="Bandwidth" value={`$${c.bandwidth}`} />
        <MetricTile label="AI" value={`$${c.ai}`} />
        <MetricTile label="Queue" value={`$${c.queue}`} />
        <MetricTile label="Storage" value={`$${c.storage}`} />
      </div>
    </StudioCard>
  );
}

function Resilience({ perf }: { perf: PerformanceArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={perf.resilience.primary} />
      <Field label="Rationale" value={perf.resilience.rationale} />
      <List title="Controls" items={perf.resilience.controls} />
    </StudioCard>
  );
}

function Validation({ perf }: { perf: PerformanceArchitectureDecision }) {
  if (perf.architectureValidation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {perf.architectureValidation.map((v) => (
        <StudioCard key={v.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{v.severity}</Pill>
            <Pill>{v.type.replace(/_/g, " ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{v.summary}</p>
        </StudioCard>
      ))}
      <StudioCard>
        <List title="Risks" items={perf.risks} />
        <List title="Evidence" items={perf.evidence} />
        <List title="Dependencies" items={perf.dependencies} />
      </StudioCard>
    </div>
  );
}

function History({
  perf,
  scale,
}: {
  perf: PerformanceArchitectureDecision;
  scale: ScalabilityArchitectureDecision;
}) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Performance
        </p>
        <ul className="mt-2 space-y-2">
          {[...perf.history].reverse().map((h) => (
            <li key={h.id} className="text-[13px] text-stone-400">
              <span className="text-stone-200">{h.action}</span> — {h.note}
            </li>
          ))}
        </ul>
      </StudioCard>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Scalability
        </p>
        <ul className="mt-2 space-y-2">
          {[...scale.history].reverse().map((h) => (
            <li key={h.id} className="text-[13px] text-stone-400">
              <span className="text-stone-200">{h.action}</span> — {h.note}
            </li>
          ))}
        </ul>
      </StudioCard>
    </div>
  );
}

function Export({
  perf,
  scale,
}: {
  perf: PerformanceArchitectureDecision;
  scale: ScalabilityArchitectureDecision;
}) {
  const download = () => {
    const blob = new Blob(
      [JSON.stringify({ performance: perf, scalability: scale }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `performance-scalability-v${perf.version}.json`;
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
