"use client";

import type { IntelligencePayload } from "@/lib/intelligence";
import {
  MetricTile,
  PanelTitle,
  ScoreGauge,
  StudioCard,
} from "@/components/brain/studio/ui";
import { DependencyGraphView, HorizontalBar } from "./diagrams";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function SeverityPill({ value }: { value: string }) {
  const tone =
    value === "critical"
      ? "bg-red-500/15 text-red-200 ring-red-500/20"
      : value === "high"
        ? "bg-amber-500/15 text-amber-200 ring-amber-500/20"
        : value === "medium"
          ? "bg-stone-500/15 text-stone-300 ring-stone-500/20"
          : "bg-white/[0.04] text-stone-400 ring-white/10";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] capitalize ring-1 ${tone}`}
    >
      {value.replace("_", " ")}
    </span>
  );
}

export function OverviewWorkspace({ report }: { report: IntelligencePayload }) {
  const failed = report.validation.issues.filter((i) => !i.passed);
  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Intelligence"
        title="Executive overview"
        description="A CTO-grade read of Blueprint consistency, risk, readiness, and cost — not another static report."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Validation"
          value={`${report.validation.score}`}
          hint={`${report.validation.failed} issues · ${report.validation.status.replace("_", " ")}`}
        />
        <MetricTile
          label="Confidence"
          value={`${report.health.confidenceScore}`}
          hint={report.health.healthStatus}
        />
        <MetricTile
          label="Readiness"
          value={`${report.readiness.overall}`}
          hint="Overall startup readiness"
        />
        <MetricTile
          label="Critical risks"
          value={String(
            report.risks.filter((r) => r.severity === "critical" || r.severity === "high")
              .length,
          )}
          hint="High or critical severity"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
            Top validation findings
          </p>
          <div className="mt-4 space-y-3">
            {failed.slice(0, 5).map((issue) => (
              <div key={issue.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] text-stone-100">{issue.title}</p>
                  <p className="mt-1 text-[12px] text-stone-500">
                    {issue.sections.join(" · ")}
                  </p>
                </div>
                <SeverityPill value={issue.severity} />
              </div>
            ))}
            {failed.length === 0 ? (
              <p className="text-[13px] text-stone-500">
                All consistency checks passed.
              </p>
            ) : null}
          </div>
        </StudioCard>
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
            Missing capabilities
          </p>
          <div className="mt-4 space-y-3">
            {report.missingFeatures.slice(0, 5).map((item) => (
              <div key={item.id}>
                <p className="text-[14px] text-stone-100">{item.name}</p>
                <p className="mt-1 text-[12px] text-stone-500">{item.reason}</p>
              </div>
            ))}
            {report.missingFeatures.length === 0 ? (
              <p className="text-[13px] text-stone-500">
                No major gaps detected.
              </p>
            ) : null}
          </div>
        </StudioCard>
      </div>
    </div>
  );
}

export function ValidationWorkspace({ report }: { report: IntelligencePayload }) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 1"
        title="Validation report"
        description="Cross-checks Business, Product, UX, Architecture, Database, API, Roadmap, and Pricing for inconsistencies."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricTile label="Passed" value={String(report.validation.passed)} />
        <MetricTile label="Failed" value={String(report.validation.failed)} />
        <MetricTile
          label="Score"
          value={`${report.validation.score}`}
          hint={report.validation.status.replace("_", " ")}
        />
      </div>
      <div className="space-y-3">
        {report.validation.issues.map((issue) => (
          <StudioCard key={issue.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <SeverityPill value={issue.severity} />
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] ring-1 ${
                      issue.passed
                        ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20"
                        : "bg-red-500/10 text-red-200 ring-red-500/20"
                    }`}
                  >
                    {issue.passed ? "Passed" : "Failed"}
                  </span>
                </div>
                <p className="text-[15px] text-stone-50">{issue.title}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-stone-400">
                  {issue.description}
                </p>
                <p className="mt-3 text-[13px] text-stone-300">
                  {issue.recommendation}
                </p>
                <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-stone-600">
                  {issue.sections.join(" → ")}
                </p>
              </div>
            </div>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function CtoWorkspace({ report }: { report: IntelligencePayload }) {
  const groups = [
    "critical",
    "high",
    "medium",
    "low",
    "future",
    "debt",
    "security",
    "performance",
    "scalability",
    "maintainability",
    "deployment",
    "infrastructure",
  ] as const;

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Module 2"
        title="AI CTO recommendations"
        description="Priority-ordered executive guidance with reason, impact, difficulty, and estimated benefit."
      />
      {groups.map((group) => {
        const items = report.recommendations.filter((r) => r.category === group);
        if (items.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-stone-500">
              {group.replace("_", " ")}
            </p>
            <div className="space-y-3">
              {items.map((rec) => (
                <StudioCard key={rec.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityPill value={rec.priority} />
                    <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] capitalize text-stone-400 ring-1 ring-white/10">
                      {rec.difficulty}
                    </span>
                  </div>
                  <p className="mt-3 text-[15px] text-stone-50">{rec.title}</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Reason" value={rec.reason} />
                    <Field label="Impact" value={rec.impact} />
                    <Field label="Estimated benefit" value={rec.estimatedBenefit} />
                    <Field
                      label="Priority"
                      value={rec.priority}
                    />
                  </div>
                </StudioCard>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RisksWorkspace({ report }: { report: IntelligencePayload }) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 3"
        title="Risk register"
        description="Business, technical, budget, timeline, architecture, deployment, security, infrastructure, AI cost, and vendor lock-in."
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {report.risks.map((risk) => (
          <StudioCard key={risk.id}>
            <div className="flex flex-wrap items-center gap-2">
              <SeverityPill value={risk.severity} />
              <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] capitalize text-stone-400 ring-1 ring-white/10">
                {risk.probability.replace("_", " ")}
              </span>
              <span className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
                {risk.category.replace("_", " ")}
              </span>
            </div>
            <p className="mt-3 text-[15px] text-stone-50">{risk.title}</p>
            <Field label="Impact" value={risk.impact} />
            <Field label="Mitigation" value={risk.mitigation} />
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ReadinessWorkspace({ report }: { report: IntelligencePayload }) {
  const scores = report.readiness;
  const entries: [string, number][] = [
    ["Overall", scores.overall],
    ["Business", scores.business],
    ["Technology", scores.technology],
    ["UX", scores.ux],
    ["Architecture", scores.architecture],
    ["Database", scores.database],
    ["Security", scores.security],
    ["Infrastructure", scores.infrastructure],
    ["Funding", scores.funding],
    ["Launch", scores.launch],
    ["Marketing", scores.marketing],
  ];

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Module 4"
        title="Startup readiness"
        description="Scored dimensions with professional gauges — no raw JSON."
      />
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        {entries.slice(0, 6).map(([label, value]) => (
          <ScoreGauge key={label} label={label} value={value} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        {entries.slice(6).map(([label, value]) => (
          <ScoreGauge key={label} label={label} value={value} />
        ))}
      </div>
      <StudioCard>
        <p className="mb-4 text-[11px] uppercase tracking-[0.16em] text-stone-500">
          Dimension bars
        </p>
        <div className="space-y-4">
          {entries.map(([label, value]) => (
            <HorizontalBar key={label} label={label} value={value} />
          ))}
        </div>
      </StudioCard>
      {report.missingFeatures.length > 0 ? (
        <div>
          <PanelTitle
            eyebrow="Module 5"
            title="Missing features"
            description="Capabilities the Blueprint implies but does not yet specify."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {report.missingFeatures.map((item) => (
              <StudioCard key={item.id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] text-stone-50">{item.name}</p>
                  <SeverityPill value={item.priority} />
                </div>
                <p className="mt-2 text-[12px] text-stone-500">{item.category}</p>
                <p className="mt-3 text-[13px] text-stone-400">{item.reason}</p>
                <p className="mt-2 text-[13px] text-stone-200">
                  {item.recommendation}
                </p>
              </StudioCard>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function DependenciesWorkspace({
  report,
}: {
  report: IntelligencePayload;
}) {
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 6"
        title="Dependency engine"
        description="Interactive graph connecting business intent through features, data, API, UI, infrastructure, and deployment."
      />
      <DependencyGraphView graph={report.dependencies} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {report.dependencies.nodes.slice(0, 9).map((node) => (
          <StudioCard key={node.id} className="p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
              {node.layer}
            </p>
            <p className="mt-2 text-[14px] text-stone-100">{node.label}</p>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function ArchitectureWorkspace({
  report,
}: {
  report: IntelligencePayload;
}) {
  const review = report.architectureReview;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 8"
        title="Architecture review"
        description="Bottlenecks and scored comparison across scalability, maintainability, performance, security, reliability, availability, and cost."
      />
      <StudioCard>
        <p className="text-[14px] leading-relaxed text-stone-300">
          {review.summary}
        </p>
        {review.bottlenecks.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {review.bottlenecks.map((item) => (
              <li key={item} className="text-[13px] text-stone-400">
                — {item}
              </li>
            ))}
          </ul>
        ) : null}
      </StudioCard>
      <div className="grid gap-3 lg:grid-cols-2">
        {review.dimensions.map((dim) => (
          <StudioCard key={dim.key}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] capitalize text-stone-100">{dim.key}</p>
              <p className="font-display text-[1.4rem] text-stone-50">
                {dim.score}
              </p>
            </div>
            <div className="mt-3">
              <HorizontalBar label="Score" value={dim.score} />
            </div>
            <Field label="Finding" value={dim.finding} />
            <Field label="Suggestion" value={dim.suggestion} />
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function CostWorkspace({ report }: { report: IntelligencePayload }) {
  const { cost } = report;
  const max = Math.max(...cost.lines.map((l) => l.amount), 1);
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 7"
        title="Cost intelligence"
        description="Explain why pricing was generated — line items, reasons, and visual breakdown."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <MetricTile
          label="Estimated total"
          value={money(cost.total, cost.currency)}
          hint={cost.narrative}
        />
        <MetricTile
          label="Line items"
          value={String(cost.lines.length)}
          hint="Explained drivers"
        />
      </div>
      <StudioCard>
        <p className="mb-4 text-[11px] uppercase tracking-[0.16em] text-stone-500">
          Breakdown
        </p>
        <div className="space-y-4">
          {cost.lines.map((line) => (
            <div key={line.id}>
              <div className="mb-1 flex items-center justify-between gap-3 text-[13px]">
                <span className="text-stone-200">{line.item}</span>
                <span className="text-stone-100">
                  {money(line.amount, line.currency)}
                </span>
              </div>
              <HorizontalBar
                label={line.category}
                value={Math.round((line.amount / max) * 100)}
              />
              <p className="mt-2 text-[12px] text-stone-500">{line.reason}</p>
            </div>
          ))}
        </div>
      </StudioCard>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-white/[0.06]">
        <table className="min-w-full text-left text-[13px]">
          <thead className="bg-white/[0.03] text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">Item</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Reason</th>
            </tr>
          </thead>
          <tbody>
            {cost.lines.map((line) => (
              <tr key={line.id} className="border-t border-white/[0.04]">
                <td className="px-4 py-3 text-stone-100">{line.item}</td>
                <td className="px-4 py-3 text-stone-400">{line.category}</td>
                <td className="px-4 py-3 text-stone-100">
                  {money(line.amount, line.currency)}
                </td>
                <td className="px-4 py-3 text-stone-500">{line.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HealthWorkspace({ report }: { report: IntelligencePayload }) {
  const health = report.health;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Module 9"
        title="Blueprint health"
        description="Version, validation status, approvals, and confidence."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Version" value={`v${health.version}`} />
        <MetricTile
          label="Health"
          value={health.healthStatus}
          hint="Composite status"
        />
        <MetricTile
          label="Validation"
          value={health.validationStatus}
        />
        <MetricTile
          label="Confidence"
          value={`${health.confidenceScore}`}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
            Approved sections
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {health.approvedSections.length === 0 ? (
              <p className="text-[13px] text-stone-500">None approved yet.</p>
            ) : (
              health.approvedSections.map((s) => (
                <span
                  key={s}
                  className="rounded-full bg-emerald-500/10 px-3 py-1 text-[12px] capitalize text-emerald-300 ring-1 ring-emerald-500/20"
                >
                  {s}
                </span>
              ))
            )}
          </div>
        </StudioCard>
        <StudioCard>
          <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
            Pending sections
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {health.pendingSections.map((s) => (
              <span
                key={s}
                className="rounded-full bg-white/[0.04] px-3 py-1 text-[12px] capitalize text-stone-300 ring-1 ring-white/10"
              >
                {s}
              </span>
            ))}
          </div>
        </StudioCard>
      </div>
      <StudioCard>
        <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
          Last validation
        </p>
        <p className="mt-3 text-[15px] text-stone-100">
          {new Date(health.lastValidation).toLocaleString()}
        </p>
        <p className="mt-2 text-[13px] text-stone-500">
          Generated for {report.startupName} · report {report.generatedAt}
        </p>
      </StudioCard>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3">
      <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
        {label}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-stone-300">{value}</p>
    </div>
  );
}
