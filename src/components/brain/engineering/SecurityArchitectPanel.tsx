"use client";

import { useState } from "react";
import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  EngineeringSessionPayload,
  SecurityArchitectureDecision,
} from "@/lib/engineering";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "authentication", label: "Authentication" },
  { id: "authorization", label: "Authorization" },
  { id: "encryption", label: "Encryption" },
  { id: "api_security", label: "API Security" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "compliance", label: "Compliance" },
  { id: "threat_model", label: "Threat Model" },
  { id: "validation", label: "Validation" },
  { id: "risks", label: "Risks" },
  { id: "history", label: "History" },
  { id: "export", label: "Export" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function SecurityArchitectPanel({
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
  const sec = current?.securityArchitecture ?? null;
  const ready =
    current?.softwareArchitecture?.status === "approved" &&
    current?.backendArchitecture?.status === "approved" &&
    current?.databaseArchitecture?.status === "approved" &&
    current?.apiArchitecture?.status === "approved";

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
          title="Security Architect"
          description="Authn, authz, encryption, and threat decisions — no middleware or crypto code."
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
            {sec ? "Regenerate" : "Run architect"}
          </button>
          <button
            type="button"
            disabled={busy || !sec || sec.status !== "draft"}
            onClick={() => onTransition("review")}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-40"
          >
            Send to review
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !sec ||
              sec.status !== "review" ||
              sec.architectureValidation.some((v) => v.severity === "error")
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
          Approve Software, Backend, Database, and API Architect decisions
          first.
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

      {!sec ? (
        <p className="text-[14px] text-stone-500">
          Run Security Architect against approved upstream packages and
          architecture decisions.
        </p>
      ) : (
        <>
          {section === "overview" ? <Overview sec={sec} /> : null}
          {section === "authentication" ? <Authentication sec={sec} /> : null}
          {section === "authorization" ? <Authorization sec={sec} /> : null}
          {section === "encryption" ? <Encryption sec={sec} /> : null}
          {section === "api_security" ? <ApiSecurity sec={sec} /> : null}
          {section === "infrastructure" ? <Infrastructure sec={sec} /> : null}
          {section === "compliance" ? <Compliance sec={sec} /> : null}
          {section === "threat_model" ? <ThreatModel sec={sec} /> : null}
          {section === "validation" ? <Validation sec={sec} /> : null}
          {section === "risks" ? <Risks sec={sec} /> : null}
          {section === "history" ? <History sec={sec} /> : null}
          {section === "export" ? <Export sec={sec} /> : null}
        </>
      )}
    </div>
  );
}

function Overview({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Auth" value={sec.authentication.strategy} />
        <MetricTile label="Authz" value={sec.authorization.primary} />
        <MetricTile label="Confidence" value={String(sec.confidence)} />
        <MetricTile label="Risk" value={String(sec.riskScore)} />
        <MetricTile label="Status" value={sec.status} />
      </div>
      <StudioCard>
        <p className="text-[18px] text-stone-50">{sec.decision}</p>
        <p className="mt-3 text-[13px] text-stone-400">{sec.rationale}</p>
      </StudioCard>
      <StudioCard>
        <List
          title="Tradeoffs"
          items={sec.tradeoffs.map(
            (t) => `${t.topic}: ${t.benefit} / ${t.cost}`,
          )}
        />
        <List title="Migration path" items={sec.migrationPath} />
        <List title="Identity" items={sec.identity.practices} />
        <List title="Secrets" items={sec.secrets.practices} />
      </StudioCard>
    </div>
  );
}

function Authentication({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <div className="space-y-3">
      {sec.authentication.comparison.map((row) => (
        <StudioCard key={row.strategy}>
          <div className="flex flex-wrap gap-2">
            <Pill>{row.strategy}</Pill>
            <Pill>{`score ${row.total}`}</Pill>
            {row.strategy === sec.authentication.strategy ? (
              <Pill>selected</Pill>
            ) : null}
          </div>
          <p className="mt-3 text-[13px] text-stone-400">{row.summary}</p>
          <p className="mt-2 text-[11px] text-stone-600">
            API {row.criteria.apiFit} · Federation {row.criteria.federationFit}{" "}
            · Compliance {row.criteria.complianceFit} · S2S{" "}
            {row.criteria.serviceToService}
          </p>
        </StudioCard>
      ))}
    </div>
  );
}

function Authorization({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={sec.authorization.primary} />
      <Field label="Rationale" value={sec.authorization.rationale} />
      <List title="Models" items={sec.authorization.models} />
      <Field
        label="Alternatives"
        value={sec.authorization.alternatives.join(", ")}
      />
    </StudioCard>
  );
}

function Encryption({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <div className="space-y-4">
      <StudioCard>
        <Field label="Primary" value={sec.encryption.primary} />
        <Field label="Rationale" value={sec.encryption.rationale} />
        <List title="Controls" items={sec.encryption.controls} />
      </StudioCard>
      <StudioCard>
        <Field label="Data protection" value={sec.dataProtection.primary} />
        <List title="Controls" items={sec.dataProtection.controls} />
      </StudioCard>
    </div>
  );
}

function ApiSecurity({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={sec.apiSecurity.primary} />
      <Field label="Rationale" value={sec.apiSecurity.rationale} />
      <List title="Controls" items={sec.apiSecurity.controls} />
    </StudioCard>
  );
}

function Infrastructure({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Primary" value={sec.infrastructure.primary} />
      <Field label="Rationale" value={sec.infrastructure.rationale} />
      <List title="Controls" items={sec.infrastructure.controls} />
    </StudioCard>
  );
}

function Compliance({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Frameworks" value={sec.compliance.primary} />
      <Field label="Rationale" value={sec.compliance.rationale} />
      <List title="Assessment" items={sec.compliance.assessment} />
    </StudioCard>
  );
}

function ThreatModel({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <div className="space-y-3">
      <StudioCard>
        <Field label="Focus" value={sec.threatModel.primary} />
        <Field label="Rationale" value={sec.threatModel.rationale} />
      </StudioCard>
      {sec.threatModel.findings.map((f) => (
        <StudioCard key={f.id}>
          <div className="flex flex-wrap gap-2">
            <Pill>{f.severity}</Pill>
            <Pill>{f.category.replace(/_/g, " ")}</Pill>
          </div>
          <p className="mt-3 text-[14px] text-stone-100">{f.summary}</p>
        </StudioCard>
      ))}
    </div>
  );
}

function Validation({ sec }: { sec: SecurityArchitectureDecision }) {
  if (sec.architectureValidation.length === 0) {
    return <p className="text-[13px] text-stone-500">No validation issues.</p>;
  }
  return (
    <div className="space-y-3">
      {sec.architectureValidation.map((v) => (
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

function Risks({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <Field label="Risk score" value={String(sec.riskScore)} />
      <List title="Risks" items={sec.risks} />
      <List title="Evidence" items={sec.evidence} />
      <List title="Dependencies" items={sec.dependencies} />
      <List title="Review notes" items={sec.reviewNotes} />
    </StudioCard>
  );
}

function History({ sec }: { sec: SecurityArchitectureDecision }) {
  return (
    <StudioCard>
      <ul className="space-y-2">
        {[...sec.history].reverse().map((h) => (
          <li key={h.id} className="text-[13px] text-stone-400">
            <span className="text-stone-200">{h.action}</span> — {h.note}
          </li>
        ))}
      </ul>
    </StudioCard>
  );
}

function Export({ sec }: { sec: SecurityArchitectureDecision }) {
  const download = () => {
    const blob = new Blob([JSON.stringify(sec, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `security-architecture-v${sec.version}.json`;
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
