"use client";

import type { ReactNode } from "react";
import type {
  RequirementsOverview,
  RequirementsPackagePayload,
} from "@/lib/requirements";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import { RequirementDependencyGraphView } from "./dependency-graph-view";

export function OverviewPanel({ data }: { data: RequirementsOverview }) {
  const current = data.current;
  if (!current) {
    return (
      <p className="text-[14px] text-stone-500">
        Generate a Requirements Package to begin.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Package"
        title="Requirements overview"
        description="Specification shell ingested from Blueprint + Intelligence. Later sprints deepen each section — Core enforces versioning and traceability."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Functional"
          value={String(current.functional.length)}
        />
        <MetricTile
          label="Non-functional"
          value={String(current.nonFunctional.length)}
        />
        <MetricTile
          label="Completeness"
          value={String(current.intelligence?.completeness.score ?? "—")}
          hint={
            current.enrichmentRequiresRereview
              ? "Re-review recommended"
              : "Package intelligence"
          }
        />
        <MetricTile
          label="Conflicts"
          value={String(current.intelligence?.conflicts.length ?? 0)}
          hint={`Coverage ${current.intelligence?.coverage.overallPercent ?? 0}%`}
        />
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Diff
        </p>
        <p className="mt-2 text-[14px] text-stone-300">{current.diff.summary}</p>
        <div className="mt-4 flex flex-wrap gap-3 text-[12px] text-stone-500">
          <span>+{current.diff.addedIds.length} added</span>
          <span>−{current.diff.removedIds.length} removed</span>
          <span>~{current.diff.changedIds.length} changed</span>
        </div>
        {current.diff.enrichmentNotes?.length ? (
          <ul className="mt-3 space-y-1">
            {current.diff.enrichmentNotes.map((note) => (
              <li key={note} className="text-[12px] text-stone-500">
                — {note}
              </li>
            ))}
          </ul>
        ) : null}
      </StudioCard>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Source inventory
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {current.sourceInventory.map((item) => (
            <div
              key={item.ref}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] px-3 py-2"
            >
              <div>
                <p className="text-[13px] text-stone-200">{item.label}</p>
                <p className="text-[11px] text-stone-600">
                  {item.layer} · {item.section}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ring-1 ${
                  item.present
                    ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
                    : "bg-white/[0.03] text-stone-500 ring-white/10"
                }`}
              >
                {item.present ? "Present" : "Missing"}
              </span>
            </div>
          ))}
        </div>
      </StudioCard>
      <p className="text-[12px] text-stone-600">
        Requirements Intelligence adds Coverage, Conflicts, Dependency Graph,
        Gap Analysis, and Completeness. No technology is selected here.
      </p>
    </div>
  );
}

export function FunctionalPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Functional"
        title="Functional requirements"
        description="Derived from Blueprint features with Intelligence cross-links. Expanded further in SPRINT_02."
      />
      <div className="space-y-3">
        {current.functional.map((req) => (
          <StudioCard key={req.id}>
            <div className="flex flex-wrap items-center gap-2">
              <IdPill value={req.id} />
              <PriorityPill value={req.priority} />
              <StatusPill value={req.status} />
            </div>
            <p className="mt-3 text-[15px] text-stone-50">{req.title}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-stone-400">
              {req.description}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Business value" value={req.businessValue} />
              <Field
                label="Complexity"
                value={`${req.complexity} — ${req.complexityFactors.join("; ")}`}
              />
              <Field
                label="Risk"
                value={`${req.risk} — ${req.riskFactors.join("; ")}`}
              />
              <Field
                label="Story points / time"
                value={`${req.estimatedStoryPoints} · ${req.estimatedDevelopmentTime}`}
              />
              <Field label="Actors" value={req.actors.join(", ")} />
              <Field label="Triggers" value={req.triggers.join(", ")} />
              <Field
                label="Preconditions"
                value={req.preconditions.join("; ")}
              />
              <Field
                label="Postconditions"
                value={req.postconditions.join("; ")}
              />
              <Field
                label="Dependencies"
                value={req.dependencies.join(", ") || "—"}
              />
              <Field
                label="Testability"
                value={`${req.testabilityScore.value} — ${req.testabilityScore.factors
                  .map((f) => `${f.label} (${f.contribution})`)
                  .join("; ")}`}
              />
            </div>
            <div className="mt-4">
              <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
                Acceptance criteria
              </p>
              <ul className="mt-2 space-y-1">
                {req.acceptanceCriteria.map((c) => (
                  <li key={c} className="text-[13px] text-stone-400">
                    — {c}
                  </li>
                ))}
              </ul>
            </div>
            <Sources sources={req.sources} />
          </StudioCard>
        ))}
        {current.functional.length === 0 ? (
          <p className="text-[13px] text-stone-500">
            No functional requirements seeded — Blueprint features may be empty.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function NonFunctionalPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Non-functional"
        title="Non-functional requirements"
        description="Every NFR includes a measurable target. Incomplete without a number."
      />
      <div className="space-y-3">
        {current.nonFunctional.map((req) => (
          <StudioCard key={req.id}>
            <div className="flex flex-wrap items-center gap-2">
              <IdPill value={req.id} />
              <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-stone-400 ring-1 ring-white/10">
                {req.category}
              </span>
              <PriorityPill value={req.priority} />
            </div>
            <p className="mt-3 text-[15px] text-stone-50">{req.title}</p>
            <p className="mt-2 text-[13px] text-stone-400">{req.description}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Metric" value={req.metric} />
              <Field label="Target" value={req.target} />
              <Field label="Measurement" value={req.measurementMethod} />
              <Field label="Validation" value={req.validationMethod} />
              <Field
                label="Risk"
                value={`${req.risk} — ${req.riskFactors.join("; ")}`}
              />
              <Field label="Owner" value={req.owner} />
              <Field label="Monitoring" value={req.monitoringStrategy} />
              <Field label="Priority" value={req.priority} />
            </div>
            <div className="mt-4 rounded-xl bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
                Measurable target
              </p>
              <p className="mt-1 text-[13px] text-stone-200">
                {req.measurableTarget}
              </p>
            </div>
            <Sources sources={req.sources} />
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ConstraintsPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Constraints"
        title="Business & technical constraints"
        description="Plus explicit assumptions. Expanded in SPRINT_03."
      />
      <Section title="Business constraints">
        {current.businessConstraints.map((c) => (
          <StudioCard key={c.id}>
            <div className="flex flex-wrap gap-2">
              <IdPill value={c.id} />
              <span className="text-[11px] text-stone-500">{c.category}</span>
            </div>
            <p className="mt-3 text-[14px] text-stone-200">{c.statement}</p>
            <Sources sources={c.sources} />
          </StudioCard>
        ))}
      </Section>
      <Section title="Technical constraints">
        {current.technicalConstraints.map((c) => (
          <StudioCard key={c.id}>
            <div className="flex flex-wrap gap-2">
              <IdPill value={c.id} />
              <span className="text-[11px] text-stone-500">{c.category}</span>
            </div>
            <p className="mt-3 text-[14px] text-stone-200">{c.statement}</p>
            <Sources sources={c.sources} />
          </StudioCard>
        ))}
      </Section>
      <Section title="Assumptions">
        {current.assumptions.map((a) => (
          <StudioCard key={a.id}>
            <IdPill value={a.id} />
            <p className="mt-3 text-[14px] text-stone-200">{a.statement}</p>
            <Sources sources={a.sources} />
          </StudioCard>
        ))}
      </Section>
    </div>
  );
}

export function TraceabilityPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current) return <Empty />;
  const matrix = current.traceability;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Matrix"
        title="Traceability matrix"
        description="Every requirement must link to a Blueprint source and a Blueprint Intelligence source. Gaps are defects."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricTile label="Complete" value={String(matrix.completeCount)} />
        <MetricTile label="Defects" value={String(matrix.defectCount)} />
        <MetricTile label="Coverage" value={`${matrix.coveragePercent}%`} />
      </div>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-white/[0.06]">
        <table className="min-w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">ID</th>
              <th className="px-4 py-3 font-medium">Section</th>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Blueprint</th>
              <th className="px-4 py-3 font-medium">Intelligence</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row) => (
              <tr key={row.requirementId} className="border-t border-white/[0.04]">
                <td className="px-4 py-3 text-stone-100">{row.requirementId}</td>
                <td className="px-4 py-3 capitalize text-stone-400">
                  {row.section.replace("_", " ")}
                </td>
                <td className="px-4 py-3 text-stone-300">{row.title}</td>
                <td className="px-4 py-3 text-stone-500">
                  {row.blueprintSources.map((s) => s.ref).join(", ") || "—"}
                </td>
                <td className="px-4 py-3 text-stone-500">
                  {row.intelligenceSources.map((s) => s.ref).join(", ") || "—"}
                </td>
                <td className="px-4 py-3">
                  {row.complete ? (
                    <span className="text-emerald-300">OK</span>
                  ) : (
                    <span className="text-amber-200" title={row.defect}>
                      Defect
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {matrix.rows.length === 0 ? (
        <p className="text-[13px] text-stone-500">No requirements to trace yet.</p>
      ) : null}
    </div>
  );
}

export function HistoryPanel({ data }: { data: RequirementsOverview }) {
  const events = data.current?.history ?? [];
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Versioning"
        title="History & versions"
        description="Draft → Approved → Archived. Diffs recorded on each regeneration and enrichment pass."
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
                {item.approvedAt
                  ? ` · Approved ${new Date(item.approvedAt).toLocaleString()}`
                  : ""}
              </p>
            </div>
            <StatusPill value={item.status} />
          </StudioCard>
        ))}
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          Package events
        </p>
        <div className="mt-3 space-y-2">
          {events.length === 0 ? (
            <p className="text-[13px] text-stone-500">No events yet.</p>
          ) : (
            events
              .slice()
              .reverse()
              .slice(0, 12)
              .map((event) => (
                <div
                  key={event.id}
                  className="flex items-start justify-between gap-3 text-[13px]"
                >
                  <p className="text-stone-300">
                    <span className="text-stone-100">{event.action}</span> —{" "}
                    {event.note}
                  </p>
                  <p className="shrink-0 text-stone-600">
                    {new Date(event.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
          )}
        </div>
      </StudioCard>
    </div>
  );
}

export function CoveragePanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current?.intelligence) return <EmptyIntel />;
  const { coverage } = current.intelligence;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Coverage"
        title="Coverage analysis"
        description="Percentage plus missing topics per category — actionable, not just a score."
      />
      <MetricTile
        label="Overall coverage"
        value={`${coverage.overallPercent}%`}
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {coverage.categories.map((cat) => (
          <StudioCard key={cat.category}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[15px] text-stone-50">{cat.category}</p>
              <p className="font-display text-[1.4rem]">{cat.percent}%</p>
            </div>
            <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-stone-600">
              Present
            </p>
            <ul className="mt-1 space-y-1">
              {cat.present.length ? (
                cat.present.map((p) => (
                  <li key={p} className="text-[12px] text-stone-400">
                    — {p}
                  </li>
                ))
              ) : (
                <li className="text-[12px] text-stone-600">None</li>
              )}
            </ul>
            <p className="mt-3 text-[11px] uppercase tracking-[0.14em] text-stone-600">
              Missing
            </p>
            <ul className="mt-1 space-y-1">
              {cat.missing.length ? (
                cat.missing.map((m) => (
                  <li key={m} className="text-[12px] text-amber-200/90">
                    — {m}
                  </li>
                ))
              ) : (
                <li className="text-[12px] text-stone-600">None</li>
              )}
            </ul>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ConflictsPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current?.intelligence) return <EmptyIntel />;
  const { conflicts } = current.intelligence;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Conflicts"
        title="Conflict detection"
        description="Warnings only — never auto-resolved. A human approves resolution."
      />
      <MetricTile label="Open conflicts" value={String(conflicts.length)} />
      <div className="space-y-3">
        {conflicts.map((c) => (
          <StudioCard key={c.id}>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-200 ring-1 ring-amber-500/20">
                {c.type.replace(/_/g, " ")}
              </span>
              <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-stone-400 ring-1 ring-white/10">
                {c.severity}
              </span>
            </div>
            <p className="mt-3 text-[14px] text-stone-100">{c.summary}</p>
            <p className="mt-2 text-[12px] text-stone-500">
              {c.requirementIds.join(" · ")}
            </p>
          </StudioCard>
        ))}
        {conflicts.length === 0 ? (
          <p className="text-[13px] text-stone-500">No conflicts detected.</p>
        ) : null}
      </div>
    </div>
  );
}

export function DependencyGraphPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current?.intelligence) return <EmptyIntel />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Dependencies"
        title="Dependency graph"
        description="Interactive graph built from functional requirement dependency fields."
      />
      <RequirementDependencyGraphView
        graph={current.intelligence.dependencyGraph}
      />
    </div>
  );
}

export function GapAnalysisPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current?.intelligence) return <EmptyIntel />;
  const { gaps } = current.intelligence;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Gaps"
        title="Gap analysis"
        description="Reports absence only — never invents features, pages, or requirements to fill gaps."
      />
      <div className="space-y-3">
        {gaps.items.map((item) => (
          <StudioCard key={item.id}>
            <p className="text-[11px] uppercase tracking-[0.14em] text-stone-500">
              {item.area}
            </p>
            <p className="mt-2 text-[14px] text-stone-200">{item.observation}</p>
            {item.relatedRequirementIds.length ? (
              <p className="mt-2 text-[12px] text-stone-500">
                Related: {item.relatedRequirementIds.join(", ")}
              </p>
            ) : null}
          </StudioCard>
        ))}
        {gaps.items.length === 0 ? (
          <p className="text-[13px] text-stone-500">No gaps reported.</p>
        ) : null}
      </div>
    </div>
  );
}

export function CompletenessPanel({
  current,
}: {
  current: RequirementsPackagePayload | null;
}) {
  if (!current?.intelligence) return <EmptyIntel />;
  const { completeness } = current.intelligence;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Completeness"
        title="Completeness score"
        description="0–100 with inspectable factors — why the number is what it is."
      />
      <MetricTile
        label="Score"
        value={String(completeness.score)}
        hint={
          current.enrichmentRequiresRereview
            ? "Substantive enrichment change — re-review flagged"
            : undefined
        }
      />
      <div className="space-y-3">
        {completeness.factors.map((f) => (
          <StudioCard key={f.key}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-stone-100">{f.label}</p>
              <p className="text-[13px] text-stone-300">
                {f.value} × {f.weight} = {f.contribution}
              </p>
            </div>
            <p className="mt-2 text-[12px] text-stone-500">{f.note}</p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

function Empty() {
  return (
    <p className="text-[14px] text-stone-500">
      Generate a Requirements Package first.
    </p>
  );
}

function EmptyIntel() {
  return (
    <p className="text-[14px] text-stone-500">
      Generate or enrich a package to run Requirements Intelligence.
    </p>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-stone-300">{value}</p>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
        {title}
      </p>
      {children}
    </div>
  );
}

function Sources({
  sources,
}: {
  sources: RequirementsPackagePayload["functional"][number]["sources"];
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {sources.map((s) => (
        <span
          key={`${s.layer}-${s.ref}-${s.excerpt ?? ""}`}
          className="rounded-full bg-white/[0.03] px-2.5 py-1 text-[11px] text-stone-500 ring-1 ring-white/10"
          title={s.excerpt}
        >
          {s.layer}:{s.section}
        </span>
      ))}
    </div>
  );
}

function IdPill({ value }: { value: string }) {
  return (
    <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-stone-200">
      {value}
    </span>
  );
}

function PriorityPill({ value }: { value: string }) {
  return (
    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-950">
      {value}
    </span>
  );
}

function StatusPill({ value }: { value: string }) {
  const tone =
    value === "approved"
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/20"
      : value === "archived"
        ? "bg-stone-500/15 text-stone-400 ring-stone-500/20"
        : "bg-white/[0.04] text-stone-300 ring-white/10";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] capitalize ring-1 ${tone}`}
    >
      {value}
    </span>
  );
}
