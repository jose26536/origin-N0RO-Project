"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  EngineeringSessionPayload,
  SoftwareArchitectureDecision,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "recommendation", label: "Recommendation" },
  { id: "alternatives", label: "Alternatives" },
  { id: "tradeoffs", label: "Tradeoffs" },
  { id: "evidence", label: "Evidence" },
  { id: "validation", label: "Validation" },
  { id: "history", label: "History" },
  { id: "comments", label: "Comments" },
  { id: "approval", label: "Approval" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function SoftwareArchitectPanel({
  current,
  busy,
  comment,
  onCommentChange,
  onRun,
  onTransition,
  onComment,
}: {
  current: EngineeringSessionPayload | null;
  busy: boolean;
  comment: string;
  onCommentChange: (value: string) => void;
  onRun: () => void;
  onTransition: (to: "review" | "approved") => void;
  onComment: () => void;
}) {
  const [section, setSection] = useState<SectionId>("overview");
  const sad = current?.softwareArchitecture ?? null;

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
          title="Software Architect"
          description="Global architecture patterns only — no frameworks, databases, or cloud choices."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || (current.status !== "draft" && current.status !== "review")}
            onClick={onRun}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            {sad ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !sad || sad.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !sad ||
              sad.status !== "review" ||
              sad.validation.some((v) => v.severity === "error")
            }
            onClick={() => onTransition("approved")}
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
          >
            Approve decision
          </button>
        </div>
      </div>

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

      {!sad ? (
        <p className="text-[14px] text-stone-500">
          Run the Software Architect against the approved Domain Model,
          Requirements, and Use Cases.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview sad={sad} /> : null}
          {section === "recommendation" ? <Recommendation sad={sad} /> : null}
          {section === "alternatives" ? <Alternatives sad={sad} /> : null}
          {section === "tradeoffs" ? <Tradeoffs sad={sad} /> : null}
          {section === "evidence" ? <Evidence sad={sad} /> : null}
          {section === "validation" ? <Validation sad={sad} /> : null}
          {section === "history" ? <History sad={sad} /> : null}
          {section === "comments" ? (
            <Comments
              sad={sad}
              comment={comment}
              onCommentChange={onCommentChange}
              onComment={onComment}
              busy={busy}
            />
          ) : null}
          {section === "approval" ? <Approval sad={sad} /> : null}
          {section === "export" ? <Export sad={sad} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Status" value={sad.status} />
        <MetricTile label="Confidence" value={`${sad.scores.confidence}`} />
        <MetricTile label="Risk" value={`${sad.scores.risk}`} />
        <MetricTile label="Scalability" value={`${sad.scores.scalability}`} />
        <MetricTile
          label="Maintainability"
          value={`${sad.scores.maintainability}`}
        />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Decision
        </p>
        <p className="mt-2 text-[18px] text-stone-50">
          {sad.decision.join(" + ")}
        </p>
        <p className="mt-3 text-[13px] text-stone-400">{sad.rationale}</p>
      </StudioCard>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Contexts"
          value={String(sad.signals.boundedContextCount)}
        />
        <MetricTile label="Entities" value={String(sad.signals.entityCount)} />
        <MetricTile label="Use cases" value={String(sad.signals.useCaseCount)} />
        <MetricTile label="Events" value={String(sad.signals.eventCount)} />
      </div>
    </div>
  );
}

function Recommendation({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <p className="text-[15px] text-stone-50">{sad.decision.join(" + ")}</p>
        <p className="mt-2 text-[13px] text-stone-400">{sad.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List title="Pros" items={sad.pros} />
        <List title="Cons" items={sad.cons} />
      </StudioCard>
      <StudioCard>
        <List title="Migration path" items={sad.migrationPath} />
        <List title="Future evolution" items={sad.futureEvolution} />
      </StudioCard>
    </div>
  );
}

function Alternatives({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {sad.optionsConsidered.map((opt) => (
        <StudioCard key={opt.patterns.join("+")}>
          <div className="flex flex-wrap gap-2">
            <Pill>{`score ${opt.score}`}</Pill>
          </div>
          <p className="mt-3 text-[15px] text-stone-50">
            {opt.patterns.join(" + ")}
          </p>
          <p className="mt-2 text-[13px] text-stone-400">{opt.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Tradeoffs({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {sad.tradeoffs.map((t) => (
        <StudioCard key={t.topic}>
          <p className="text-[15px] text-stone-50">{t.topic}</p>
          <p className="mt-2 text-[13px] text-stone-300">Benefit: {t.benefit}</p>
          <p className="mt-1 text-[13px] text-stone-500">Cost: {t.cost}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Evidence({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <List title="Evidence" items={sad.evidence} />
      </StudioCard>
      <StudioCard>
        <Field
          label="Related requirements"
          value={sad.relatedRequirements.join(", ") || "—"}
        />
        <Field
          label="Related use cases"
          value={sad.relatedUseCases.join(", ") || "—"}
        />
        <Field
          label="Related contexts"
          value={sad.relatedContexts.join(", ") || "—"}
        />
        <Field
          label="Grounded domain objects"
          value={sad.groundedDomainObjects.slice(0, 30).join(", ") || "—"}
        />
      </StudioCard>
    </div>
  );
}

function Validation({ sad }: { sad: SoftwareArchitectureDecision }) {
  if (sad.validation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {sad.validation.map((v) => (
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

function History({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...sad.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}

function Comments({
  sad,
  comment,
  onCommentChange,
  onComment,
  busy,
}: {
  sad: SoftwareArchitectureDecision;
  comment: string;
  onCommentChange: (value: string) => void;
  onComment: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={comment}
            onChange={(e) => onCommentChange(e.target.value)}
            placeholder="Review note…"
            className="flex-1 rounded-xl bg-white/[0.04] px-3 py-2 text-[13px] text-stone-100 outline-none ring-1 ring-white/10"
          />
          <button
            type="button"
            disabled={busy || !comment.trim()}
            onClick={onComment}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Post
          </button>
        </div>
      </StudioCard>
      {sad.comments.map((c) => (
        <StudioCard key={c.id}>
          <p className="text-[13px] text-stone-300">{c.body}</p>
          <p className="mt-2 text-[11px] text-stone-600">
            {new Date(c.createdAt).toLocaleString()}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Approval({ sad }: { sad: SoftwareArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Status" value={sad.status} />
      <Field label="Version" value={`v${sad.version}`} />
      <Field
        label="Approved at"
        value={
          sad.approvedAt ? new Date(sad.approvedAt).toLocaleString() : "—"
        }
      />
      <Field
        label="Blocking errors"
        value={String(sad.validation.filter((v) => v.severity === "error").length)}
      />
      <p className="mt-4 text-[13px] text-stone-500">
        Draft → Review → Approved. Errors must be clear before approval.
      </p>
    </StudioCard>
  );
}

function Export({ sad }: { sad: SoftwareArchitectureDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(sad, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `software-architecture-v${sad.version}.json`;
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
