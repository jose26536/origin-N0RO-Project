"use client";

import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  EngineeringOverview,
  EngineeringSessionPayload,
} from "@/lib/engineering";

export function OverviewPanel({ data }: { data: EngineeringOverview }) {
  const current = data.current;
  if (!current) {
    return (
      <p className="text-[14px] text-stone-500">
        Open an Engineering Session from an approved Domain Model Package.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Operating system"
        title="Engineering Brain overview"
        description="Infrastructure for the AI architect council — no technology selections in this sprint."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Session" value={`v${current.version}`} />
        <MetricTile label="Status" value={current.status} />
        <MetricTile
          label="Enabled architects"
          value={String(current.registry.filter((a) => a.enabled).length)}
        />
        <MetricTile
          label="Open conflicts"
          value={String(current.conflicts.length)}
        />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Diff
        </p>
        <p className="mt-2 text-[14px] text-stone-300">{current.diff.summary}</p>
      </StudioCard>
      {current.validation.length > 0 ? (
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
            Validation
          </p>
          <ul className="mt-3 space-y-2">
            {current.validation.map((v) => (
              <li key={v.id} className="text-[13px] text-stone-400">
                <span className="text-stone-200">{v.severity}</span> — {v.summary}
              </li>
            ))}
          </ul>
        </StudioCard>
      ) : null}
    </div>
  );
}

export function CouncilPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Council"
        title="Architect council"
        description="Seats exist. Decisions wait for specialist sprints."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {current.registry
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((arch) => {
            const decision = current.decisions.find(
              (d) => d.architect === arch.id,
            );
            return (
              <StudioCard key={arch.id}>
                <div className="flex flex-wrap gap-2">
                  <Pill>{arch.status}</Pill>
                  <Pill>{`#${arch.order}`}</Pill>
                </div>
                <p className="mt-3 text-[15px] text-stone-50">{arch.label}</p>
                <p className="mt-2 text-[13px] text-stone-400">{arch.role}</p>
                <p className="mt-3 text-[12px] text-stone-500">
                  Decision: {decision?.status ?? "—"} · {decision?.id ?? "none"}
                </p>
              </StudioCard>
            );
          })}
      </div>
    </div>
  );
}

export function ArchitectsPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Registry"
        title="Architect registry"
        description="Enabled, order, dependencies, and status — configurable, technology-free."
      />
      <div className="space-y-3">
        {current.registry
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((arch) => (
            <StudioCard key={arch.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{arch.id}</Pill>
                <Pill>{arch.enabled ? "enabled" : "disabled"}</Pill>
                <Pill>{arch.status}</Pill>
              </div>
              <p className="mt-3 text-[15px] text-stone-50">{arch.label}</p>
              <p className="mt-2 text-[13px] text-stone-400">{arch.role}</p>
              <Field
                label="Dependencies"
                value={arch.dependencies.join(", ") || "—"}
              />
            </StudioCard>
          ))}
      </div>
    </div>
  );
}

export function SessionsPanel({ data }: { data: EngineeringOverview }) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Sessions"
        title="Engineering sessions"
        description="Each session binds to one approved Domain Model version."
      />
      {data.history.length === 0 ? (
        <p className="text-[13px] text-stone-500">No sessions yet.</p>
      ) : (
        <div className="space-y-3">
          {data.history.map((row) => (
            <StudioCard key={row.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{`v${row.version}`}</Pill>
                <Pill>{row.status}</Pill>
              </div>
              <p className="mt-2 text-[12px] text-stone-500">
                Created {new Date(row.createdAt).toLocaleString()}
                {row.approvedAt
                  ? ` · Approved ${new Date(row.approvedAt).toLocaleString()}`
                  : ""}
              </p>
              {data.current?.id === row.id ? (
                <p className="mt-2 text-[12px] text-stone-400">
                  Domain Model v{data.current.domainModelVersion} · Package{" "}
                  {data.current.domainModelPackageId}
                </p>
              ) : null}
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function DecisionGraphPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Graph"
        title="Decision graph"
        description="Decision slots and their dependency edges — empty reasons until specialist sprints."
      />
      <div className="space-y-3">
        {current.decisions.map((d) => (
          <StudioCard key={d.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{d.id}</Pill>
              <Pill>{d.architect}</Pill>
              <Pill>{d.status}</Pill>
            </div>
            <p className="mt-3 text-[13px] text-stone-300">{d.reason}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field
                label="Dependencies"
                value={d.dependencies.join(", ") || "—"}
              />
              <Field
                label="Sources"
                value={d.sources.map((s) => `${s.kind}:${s.ref}`).join(" · ")}
              />
            </div>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function DependenciesPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Dependencies"
        title="Architect dependency graph"
        description="Configurable cascade from Software Architect through to CTO."
      />
      {current.dependencyGraph.length === 0 ? (
        <p className="text-[13px] text-stone-500">No edges.</p>
      ) : (
        <div className="space-y-3">
          {current.dependencyGraph.map((edge) => (
            <StudioCard key={edge.id}>
              <Pill>{edge.id}</Pill>
              <p className="mt-3 text-[14px] text-stone-100">
                {edge.fromArchitect} → {edge.toArchitect}
              </p>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkflowPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Lifecycle"
        title="Workflow"
        description="Draft → Review → Approved → Superseded → Archived. Invalid transitions are rejected."
      />
      <StudioCard>
        <p className="text-[13px] text-stone-300">
          Current session status:{" "}
          <span className="text-stone-50">{current.status}</span>
        </p>
      </StudioCard>
      <div className="space-y-2">
        {current.workflow.allowedTransitions.map((t) => (
          <StudioCard key={`${t.from}-${t.to}`}>
            <p className="text-[13px] text-stone-300">
              {t.from} → {t.to}
            </p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ConflictsPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Detection"
        title="Conflicts"
        description="Detection only — no automatic resolution."
      />
      {current.conflicts.length === 0 ? (
        <p className="text-[13px] text-stone-500">No conflicts detected.</p>
      ) : (
        <div className="space-y-3">
          {current.conflicts.map((c) => (
            <StudioCard key={c.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{c.severity}</Pill>
                <Pill>{c.type.replace(/_/g, " ")}</Pill>
              </div>
              <p className="mt-3 text-[14px] text-stone-100">{c.summary}</p>
            </StudioCard>
          ))}
        </div>
      )}
      <PanelTitle
        eyebrow="CTO"
        title="Arbitration queue"
        description="Infrastructure records only — CTO does not resolve yet."
      />
      {current.arbitrations.length === 0 ? (
        <p className="text-[13px] text-stone-500">No open arbitrations.</p>
      ) : (
        <div className="space-y-3">
          {current.arbitrations.map((a) => (
            <StudioCard key={a.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{a.status}</Pill>
                <Pill>{a.id}</Pill>
              </div>
              <p className="mt-3 text-[14px] text-stone-100">{a.reason}</p>
              <p className="mt-2 text-[12px] text-stone-500">
                {a.decisionA} ↔ {a.decisionB}
              </p>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewsPanel({
  current,
  comment,
  onCommentChange,
  onPostComment,
  busy,
}: {
  current: EngineeringSessionPayload | null;
  comment: string;
  onCommentChange: (value: string) => void;
  onPostComment: () => void;
  busy: boolean;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Reviews"
        title="Comments & review notes"
        description="Discussion threads for architects, decisions, and the session."
      />
      <StudioCard>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={comment}
            onChange={(e) => onCommentChange(e.target.value)}
            placeholder="Add a review comment…"
            className="flex-1 rounded-xl bg-white/[0.04] px-3 py-2 text-[13px] text-stone-100 outline-none ring-1 ring-white/10"
          />
          <button
            type="button"
            disabled={busy || !comment.trim()}
            onClick={onPostComment}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Post
          </button>
        </div>
      </StudioCard>
      <div className="space-y-3">
        {current.comments.map((c) => (
          <StudioCard key={c.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{c.kind.replace(/_/g, " ")}</Pill>
              <Pill>{c.targetType}</Pill>
            </div>
            <p className="mt-3 text-[13px] text-stone-300">{c.body}</p>
            <p className="mt-2 text-[11px] text-stone-600">
              {new Date(c.createdAt).toLocaleString()}
            </p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function HistoryPanel({ data }: { data: EngineeringOverview }) {
  const current = data.current;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Versioning"
        title="History"
        description="Session versions, restores trail, and event log."
      />
      <div className="space-y-3">
        {data.history.map((row) => (
          <StudioCard key={row.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{`v${row.version}`}</Pill>
              <Pill>{row.status}</Pill>
            </div>
            <p className="mt-2 text-[12px] text-stone-500">
              {new Date(row.createdAt).toLocaleString()}
            </p>
          </StudioCard>
        ))}
      </div>
      {current ? (
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
            Event log
          </p>
          <ul className="mt-3 space-y-2">
            {[...current.history].reverse().map((evt) => (
              <li key={evt.id} className="text-[13px] text-stone-400">
                <span className="text-stone-200">{evt.action}</span> — {evt.note}
              </li>
            ))}
          </ul>
        </StudioCard>
      ) : null}
    </div>
  );
}

export function AuditPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Immutable"
        title="Audit log"
        description="Created, updated, reviewed, approved, archived — append-only."
      />
      <div className="space-y-3">
        {[...current.audit].reverse().map((entry) => (
          <StudioCard key={entry.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{entry.action}</Pill>
              <Pill>{entry.targetType}</Pill>
            </div>
            <p className="mt-3 text-[13px] text-stone-300">{entry.note}</p>
            <p className="mt-2 text-[11px] text-stone-600">
              {entry.actor} · {new Date(entry.createdAt).toLocaleString()}
            </p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ExportPanel({
  current,
}: {
  current: EngineeringSessionPayload | null;
}) {
  if (!current) return <Empty />;

  const download = () => {
    const blob = new Blob([JSON.stringify(current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `engineering-session-v${current.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Export"
        title="Export center"
        description="Session JSON only — no technology package, no Product Generator output."
      />
      <button
        type="button"
        onClick={download}
        className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
      >
        Export session JSON
      </button>
    </div>
  );
}

function Empty() {
  return (
    <p className="text-[14px] text-stone-500">
      Open an Engineering Session first.
    </p>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3">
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
