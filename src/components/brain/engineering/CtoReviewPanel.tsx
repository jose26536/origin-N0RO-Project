"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  CtoReviewDecision,
  EngineeringSessionPayload,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "cross_validation", label: "Cross Validation" },
  { id: "dependency_graph", label: "Dependency Graph" },
  { id: "conflict_matrix", label: "Conflict Matrix" },
  { id: "risk_analysis", label: "Risk Analysis" },
  { id: "confidence", label: "Confidence" },
  { id: "readiness", label: "Readiness" },
  { id: "governance", label: "Governance" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function CtoReviewPanel({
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
  const cto = current?.ctoReview ?? null;
  const ready =
    current?.softwareArchitecture?.status === "approved" &&
    current?.backendArchitecture?.status === "approved" &&
    current?.databaseArchitecture?.status === "approved" &&
    current?.apiArchitecture?.status === "approved" &&
    current?.securityArchitecture?.status === "approved" &&
    current?.performanceArchitecture?.status === "approved" &&
    current?.scalabilityArchitecture?.status === "approved";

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
          eyebrow="Governance"
          title="CTO Review"
          description="Engineering Review Board — validates consistency across approved architects. No technology choices."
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
            {cto ? "Regenerate" : "Run review"}
          </button>
          <button
            type="button"
            disabled={busy || !cto || cto.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !cto ||
              cto.status !== "review" ||
              cto.governance === "blocked" ||
              cto.governance === "reject"
            }
            onClick={() => onTransition("approved")}
            className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950 disabled:opacity-40"
          >
            Approve decision set
          </button>
        </div>
      </div>

      {!ready ? (
        <div className="rounded-2xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-100 ring-1 ring-amber-500/20">
          Approve Software, Backend, Database, API, Security, and Performance
          &amp; Scalability decisions first.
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

      {!cto ? (
        <p className="text-[14px] text-stone-500">
          Run the CTO Engineering Review Board against approved upstream
          packages and specialist decisions.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview cto={cto} /> : null}
          {section === "cross_validation" ? (
            <CrossValidation cto={cto} />
          ) : null}
          {section === "dependency_graph" ? (
            <DependencyGraph cto={cto} />
          ) : null}
          {section === "conflict_matrix" ? (
            <ConflictMatrix cto={cto} />
          ) : null}
          {section === "risk_analysis" ? <RiskAnalysis cto={cto} /> : null}
          {section === "confidence" ? <Confidence cto={cto} /> : null}
          {section === "readiness" ? <Readiness cto={cto} /> : null}
          {section === "governance" ? <Governance cto={cto} /> : null}
          {section === "history" ? <History cto={cto} /> : null}
          {section === "export" ? <Export cto={cto} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ cto }: { cto: CtoReviewDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Governance" value={cto.governance.replace(/_/g, " ")} />
        <MetricTile label="Confidence" value={String(cto.confidenceScore)} />
        <MetricTile label="Readiness" value={String(cto.readiness.readiness)} />
        <MetricTile label="Risk" value={String(cto.riskScore)} />
        <MetricTile label="Status" value={cto.status} />
      </div>
      <StudioCard>
        <p className="text-[18px] text-stone-50">{cto.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{cto.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List title="Blocking issues" items={cto.blockingIssues} />
        <List title="Review notes" items={cto.reviewNotes} />
        <List title="Evidence" items={cto.evidence} />
      </StudioCard>
    </div>
  );
}

function CrossValidation({ cto }: { cto: CtoReviewDecision }) {
  return (
    <div className="space-y-3">
      {cto.crossValidation.map((row) => (
        <StudioCard key={row.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{row.status}</Pill>
            <Pill>{`${row.from} → ${row.to}`}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{row.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function DependencyGraph({ cto }: { cto: CtoReviewDecision }) {
  const d = cto.dependencyReport;
  return (
    <div className="space-y-4">
      <StudioCard>
        <List
          title="Nodes"
          items={d.nodes.map((n) => `${n.label}: ${n.status}`)}
        />
        <List
          title="Edges"
          items={d.edges.map(
            (e) => `${e.from} → ${e.to} (${e.valid ? "ok" : "broken"})`,
          )}
        />
      </StudioCard>
      <StudioCard>
        <List title="Broken" items={d.broken} />
        <List title="Missing approvals" items={d.missingApprovals} />
        <List title="Invalid order" items={d.invalidOrder} />
        <List title="Unresolved blockers" items={d.unresolvedBlockers} />
      </StudioCard>
    </div>
  );
}

function ConflictMatrix({ cto }: { cto: CtoReviewDecision }) {
  if (cto.conflictMatrix.length === 0) {
    return (
      <p className="text-[13px] text-stone-500">No conflicts detected.</p>
    );
  }
  return (
    <div className="space-y-3">
      {cto.conflictMatrix.map((c) => (
        <StudioCard key={c.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{c.severity}</Pill>
            <Pill>{c.type.replace(/_/g, " ")}</Pill>
            <Pill>{c.architects.join(" · ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{c.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function RiskAnalysis({ cto }: { cto: CtoReviewDecision }) {
  const r = cto.riskAnalysis;
  return (
    <StudioCard>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <MetricTile label="Overall" value={String(r.overall)} />
        <MetricTile label="Engineering" value={String(r.engineeringRisk)} />
        <MetricTile label="Delivery" value={String(r.deliveryRisk)} />
        <MetricTile label="Maintainability" value={String(r.maintainability)} />
        <MetricTile label="Complexity" value={String(r.complexity)} />
        <MetricTile label="Operational" value={String(r.operationalRisk)} />
        <MetricTile label="Tech debt" value={String(r.technicalDebt)} />
        <MetricTile label="Vendor lock-in" value={String(r.vendorLockIn)} />
        <MetricTile
          label="Migration risk"
          value={String(r.futureMigrationRisk)}
        />
      </div>
    </StudioCard>
  );
}

function Confidence({ cto }: { cto: CtoReviewDecision }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <MetricTile label="Overall" value={String(cto.confidence.overall)} />
        <MetricTile
          label="Consistency"
          value={String(cto.confidence.consistency)}
        />
      </div>
      <div className="space-y-3">
        {cto.confidence.perArchitect.map((a) => (
          <StudioCard key={a.architect}>
            <div className="flex flex-wrap gap-2">
              <Pill>{a.architect}</Pill>
              <Pill>{`confidence ${a.confidence}`}</Pill>
              <Pill>{`risk ${a.risk}`}</Pill>
              <Pill>{a.status}</Pill>
            </div>
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

function Readiness({ cto }: { cto: CtoReviewDecision }) {
  const r = cto.readiness;
  return (
    <StudioCard>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricTile label="Readiness" value={String(r.readiness)} />
        <MetricTile
          label="Production"
          value={String(r.productionReadiness)}
        />
        <MetricTile
          label="Enterprise"
          value={String(r.enterpriseReadiness)}
        />
      </div>
      <List title="Factors" items={r.factors} />
    </StudioCard>
  );
}

function Governance({ cto }: { cto: CtoReviewDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field label="Verdict" value={cto.governance.replace(/_/g, " ")} />
        <Field label="Decision" value={cto.decision} />
        <List
          title="Recommendations"
          items={cto.recommendations.map(
            (r) => `${r.action} → ${r.target}: ${r.summary}`,
          )}
        />
        <List title="Alternatives" items={cto.alternatives} />
      </StudioCard>
    </div>
  );
}

function History({ cto }: { cto: CtoReviewDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...cto.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}

function Export({ cto }: { cto: CtoReviewDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(cto, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cto-review-v${cto.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button
      type="button"
      onClick={download}
      className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
    >
      Export decision set JSON
    </button>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return (
      <div className="mt-4 first:mt-0">
        <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
          {title}
        </p>
        <p className="mt-2 text-[13px] text-stone-500">None</p>
      </div>
    );
  }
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
