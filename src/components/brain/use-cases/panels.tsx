"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type {
  UseCasesOverview,
  UseCasesPackagePayload,
} from "@/lib/use-cases";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";

export function OverviewPanel({ data }: { data: UseCasesOverview }) {
  const current = data.current;
  if (!current) {
    return (
      <p className="text-[14px] text-stone-500">
        Generate a Use Cases Package from an approved Requirements Package.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Package"
        title="Use Cases overview"
        description="Business flows derived only from approved requirements — never from raw Blueprint or technology menus."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Use cases" value={String(current.useCases.length)} />
        <MetricTile label="Flows" value={String(current.systemFlows.length)} />
        <MetricTile
          label="Coverage"
          value={`${current.coverage.coveragePercent}%`}
        />
        <MetricTile
          label="Validation"
          value={String(current.validation.length)}
          hint="Open issues"
        />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Diff
        </p>
        <p className="mt-2 text-[14px] text-stone-300">{current.diff.summary}</p>
      </StudioCard>
    </div>
  );
}

export function UseCasesPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Catalog"
        title="Use cases"
        description="Every functional requirement maps to at least one use case with full executable metadata."
      />
      <div className="space-y-3">
        {current.useCases.map((uc) => (
          <StudioCard key={uc.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{uc.id}</Pill>
              <Pill>{uc.priority}</Pill>
              <Pill>{uc.complexity}</Pill>
            </div>
            <p className="mt-3 text-[15px] text-stone-50">{uc.name}</p>
            <p className="mt-2 text-[13px] text-stone-400">{uc.description}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Primary actor" value={uc.primaryActor} />
              <Field
                label="Secondary actors"
                value={uc.secondaryActors.join(", ") || "—"}
              />
              <Field label="Goal" value={uc.goal} />
              <Field label="Business value" value={uc.businessValue} />
              <Field label="Trigger" value={uc.trigger} />
              <Field
                label="Related requirements"
                value={uc.relatedRequirements.join(", ")}
              />
              <Field
                label="Story points"
                value={String(uc.estimatedStoryPoints)}
              />
              <Field
                label="Dependencies"
                value={uc.dependencies.join(", ") || "—"}
              />
            </div>
            <List title="Main success flow" items={uc.mainSuccessFlow} />
            <List title="Alternative flows" items={uc.alternativeFlows} />
            <List title="Exceptions" items={uc.exceptions} />
            <List title="Preconditions" items={uc.preconditions} />
            <List title="Postconditions" items={uc.postConditions} />
            <List title="Business rules" items={uc.businessRules} />
            <List title="Acceptance criteria" items={uc.acceptanceCriteria} />
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function FlowsPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Flows"
        title="System flows"
        description="Only flows supported by requirements are generated."
      />
      {current.systemFlows.length === 0 ? (
        <p className="text-[13px] text-stone-500">
          No matching system flows for the current requirements.
        </p>
      ) : (
        <div className="space-y-4">
          {current.systemFlows.map((flow) => (
            <StudioCard key={flow.id}>
              <p className="text-[15px] text-stone-50">{flow.name}</p>
              <p className="mt-1 text-[12px] text-stone-500">
                Requirements: {flow.relatedRequirementIds.join(", ") || "—"} ·
                Use cases: {flow.relatedUseCaseIds.join(", ") || "—"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {flow.steps.map((step, index) => (
                  <div key={step.id} className="flex items-center gap-2">
                    <span className="rounded-xl bg-white/[0.04] px-3 py-2 text-[12px] text-stone-200 ring-1 ring-white/10">
                      {step.label}
                    </span>
                    {index < flow.steps.length - 1 ? (
                      <span className="text-stone-600">→</span>
                    ) : null}
                  </div>
                ))}
              </div>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function JourneyPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  const [active, setActive] = useState<string | null>(null);
  const journey = current?.journey;

  const positioned = useMemo(() => {
    if (!journey) return new Map();
    const width = 920;
    const byRole = new Map<string, typeof journey.nodes>();
    for (const node of journey.nodes) {
      const list = byRole.get(node.role) ?? [];
      list.push(node);
      byRole.set(node.role, list);
    }
    const roles = [...byRole.keys()];
    const map = new Map<
      string,
      { x: number; y: number; node: (typeof journey.nodes)[number] }
    >();
    roles.forEach((role, row) => {
      const nodes = byRole.get(role) ?? [];
      nodes.forEach((node, index) => {
        const x =
          nodes.length === 1
            ? width / 2
            : 70 + (index * (width - 140)) / Math.max(nodes.length - 1, 1);
        map.set(node.id, { x, y: 60 + row * 90, node });
      });
    });
    return map;
  }, [journey]);

  if (!current) return <Empty />;

  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Journey"
        title="User journey map"
        description="One connected map across roles present in the use cases."
      />
      <StudioCard className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <svg viewBox="0 0 920 420" className="min-w-[720px] w-full">
            {current.journey.edges.map((edge) => {
              const from = positioned.get(edge.from);
              const to = positioned.get(edge.to);
              if (!from || !to) return null;
              return (
                <line
                  key={edge.id}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="rgba(231,229,228,0.25)"
                  strokeWidth={1.2}
                />
              );
            })}
            {[...positioned.values()].map(({ x, y, node }) => (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onClick={() =>
                  setActive((c) => (c === node.id ? null : node.id))
                }
              >
                <motion.circle
                  r={active === node.id ? 16 : 12}
                  fill={active === node.id ? "#e7e5e4" : "#1c1917"}
                  stroke="rgba(255,255,255,0.18)"
                />
                <text
                  y={28}
                  textAnchor="middle"
                  className="fill-stone-400"
                  style={{ fontSize: 10 }}
                >
                  {node.useCaseId}
                </text>
              </g>
            ))}
          </svg>
        </div>
        {active ? (
          <div className="border-t border-white/[0.05] px-5 py-4 text-[13px] text-stone-300">
            {positioned.get(active)?.node.role} —{" "}
            {positioned.get(active)?.node.label}
          </div>
        ) : null}
      </StudioCard>

      <div className="space-y-3">
        {current.stateMachines.map((sm) => (
          <StudioCard key={sm.id}>
            <p className="text-[15px] text-stone-50">{sm.entity}</p>
            <p className="mt-1 text-[12px] text-stone-500">
              States: {sm.states.join(" · ")}
            </p>
            <ul className="mt-3 space-y-1">
              {sm.transitions.map((t) => (
                <li
                  key={`${t.from}-${t.to}-${t.on}`}
                  className="text-[13px] text-stone-400"
                >
                  {t.from} → {t.to}{" "}
                  <span className="text-stone-600">on {t.on}</span>
                </li>
              ))}
            </ul>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function PermissionsPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Access"
        title="Permissions matrix"
        description="Role → Allowed Actions → Protected Resources → Business Rules."
      />
      <div className="overflow-x-auto rounded-2xl ring-1 ring-white/[0.06]">
        <table className="min-w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Resource</th>
              <th className="px-4 py-3 font-medium">Business rule</th>
            </tr>
          </thead>
          <tbody>
            {current.permissions.map((row, index) => (
              <tr
                key={`${row.role}-${row.action}-${index}`}
                className="border-t border-white/[0.04]"
              >
                <td className="px-4 py-3 text-stone-100">{row.role}</td>
                <td className="px-4 py-3 text-stone-300">{row.action}</td>
                <td className="px-4 py-3 text-stone-300">{row.resource}</td>
                <td className="px-4 py-3 text-stone-500">{row.businessRule}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SequencesPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Sequences"
        title="Sequence diagrams"
        description="Valid Mermaid syntax for key flows present in requirements."
      />
      {current.sequences.length === 0 ? (
        <p className="text-[13px] text-stone-500">
          No sequence diagrams matched current requirements.
        </p>
      ) : (
        current.sequences.map((seq) => (
          <StudioCard key={seq.id}>
            <p className="text-[15px] text-stone-50">{seq.name}</p>
            <p className="mt-1 text-[12px] text-stone-500">
              {seq.relatedRequirementIds.join(", ")}
            </p>
            <pre className="mt-4 overflow-x-auto rounded-xl bg-black/40 p-4 text-[12px] leading-relaxed text-stone-300">
              {seq.mermaid}
            </pre>
          </StudioCard>
        ))
      )}
    </div>
  );
}

export function CoveragePanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Coverage"
        title="Requirement coverage"
        description="Every functional requirement must have ≥1 linked use case."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricTile
          label="Coverage"
          value={`${current.coverage.coveragePercent}%`}
        />
        <MetricTile
          label="Covered"
          value={String(current.coverage.coveredRequirementIds.length)}
        />
        <MetricTile
          label="Uncovered"
          value={String(current.coverage.uncoveredRequirementIds.length)}
        />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Uncovered requirements
        </p>
        {current.coverage.uncoveredRequirementIds.length === 0 ? (
          <p className="mt-2 text-[13px] text-stone-400">None — full coverage.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {current.coverage.uncoveredRequirementIds.map((id) => (
              <li key={id} className="text-[13px] text-amber-200">
                — {id}
              </li>
            ))}
          </ul>
        )}
      </StudioCard>
    </div>
  );
}

export function ValidationPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Validation"
        title="Validation issues"
        description="Surfaced for human resolution — never silently auto-fixed."
      />
      <div className="space-y-3">
        {current.validation.map((issue) => (
          <StudioCard key={issue.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{issue.type.replace(/_/g, " ")}</Pill>
              <Pill>{issue.severity}</Pill>
            </div>
            <p className="mt-3 text-[14px] text-stone-100">{issue.summary}</p>
            <p className="mt-2 text-[12px] text-stone-500">
              {issue.useCaseIds.join(" · ") || "—"}
            </p>
          </StudioCard>
        ))}
        {current.validation.length === 0 ? (
          <p className="text-[13px] text-stone-500">No validation issues.</p>
        ) : null}
      </div>
    </div>
  );
}

export function HistoryPanel({
  data,
  comment,
  onCommentChange,
  onPostComment,
  busy,
}: {
  data: UseCasesOverview;
  comment: string;
  onCommentChange: (value: string) => void;
  onPostComment: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Versioning"
        title="History & comments"
        description="Draft → Approved → Archived with event history."
      />
      <div className="space-y-3">
        {data.history.map((item) => (
          <StudioCard
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-[15px] text-stone-50">v{item.version}</p>
              <p className="mt-1 text-[12px] text-stone-500">
                {new Date(item.createdAt).toLocaleString()}
              </p>
            </div>
            <Pill>{item.status}</Pill>
          </StudioCard>
        ))}
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Comments
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={comment}
            onChange={(e) => onCommentChange(e.target.value)}
            placeholder="Add a comment…"
            className="flex-1 rounded-xl border border-white/10 bg-transparent px-3 py-2 text-[13px] outline-none"
          />
          <button
            type="button"
            disabled={busy || !data.current}
            onClick={onPostComment}
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
          >
            Post
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {(data.current?.comments ?? []).map((c) => (
            <div key={c.id} className="text-[13px]">
              <p className="text-stone-200">{c.body}</p>
              <p className="mt-1 text-stone-600">
                {new Date(c.createdAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </StudioCard>
    </div>
  );
}

export function ExportPanel({
  current,
}: {
  current: UseCasesPackagePayload | null;
}) {
  if (!current) return <Empty />;

  const download = () => {
    const blob = new Blob([JSON.stringify(current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `use-cases-v${current.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadMermaid = () => {
    const body = current.sequences.map((s) => `## ${s.name}\n\n\`\`\`mermaid\n${s.mermaid}\n\`\`\``).join("\n\n");
    const blob = new Blob([body], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `use-cases-sequences-v${current.version}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Export"
        title="Export center"
        description="JSON package and Mermaid sequence markdown."
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={download}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          Export JSON
        </button>
        <button
          type="button"
          onClick={downloadMermaid}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          Export sequences (Markdown)
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          Print
        </button>
      </div>
    </div>
  );
}

function Empty() {
  return (
    <p className="text-[14px] text-stone-500">
      Generate a Use Cases Package first.
    </p>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 text-[13px] text-stone-300">{value}</p>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4">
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

function Pill({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] capitalize text-stone-300 ring-1 ring-white/10">
      {children}
    </span>
  );
}
