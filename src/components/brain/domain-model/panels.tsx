"use client";

import {
  MetricTile,
  PanelTitle,
  StudioCard,
} from "@/components/brain/studio/ui";
import type {
  DomainModelOverview,
  DomainModelPackagePayload,
} from "@/lib/domain-model";

export function OverviewPanel({ data }: { data: DomainModelOverview }) {
  const current = data.current;
  if (!current) {
    return (
      <p className="text-[14px] text-stone-500">
        Generate a Domain Model Package from approved Requirements and Use Cases.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Package"
        title="Domain Model overview"
        description="Entities, relationships, rules, and messaging derived only from approved Requirements and Use Cases."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Entities" value={String(current.entities.length)} />
        <MetricTile
          label="Relationships"
          value={String(current.relationships.length)}
        />
        <MetricTile
          label="Contexts"
          value={String(current.boundedContexts.length)}
        />
        <MetricTile
          label="Coverage"
          value={`${current.coverage.coveragePercent}%`}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Rules" value={String(current.businessRules.length)} />
        <MetricTile label="Events" value={String(current.events.length)} />
        <MetricTile label="Commands" value={String(current.commands.length)} />
        <MetricTile label="Queries" value={String(current.queries.length)} />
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

export function EntitiesPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Catalog"
        title="Entities"
        description="Aggregates, entities, value objects, and enums with full traceability."
      />
      <div className="space-y-3">
        {current.entities.map((ent) => (
          <StudioCard key={ent.id}>
            <div className="flex flex-wrap gap-2">
              <Pill>{ent.id}</Pill>
              <Pill>{ent.kind.replace(/_/g, " ")}</Pill>
              <Pill>{ent.owner}</Pill>
            </div>
            <p className="mt-3 text-[15px] text-stone-50">{ent.name}</p>
            <p className="mt-2 text-[13px] text-stone-400">{ent.description}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Purpose" value={ent.purpose} />
              <Field label="Bounded context" value={ent.boundedContextId} />
              <Field
                label="Related requirements"
                value={ent.relatedRequirements.join(", ") || "—"}
              />
              <Field
                label="Related use cases"
                value={ent.relatedUseCases.join(", ") || "—"}
              />
            </div>
            <List
              title="Fields"
              items={ent.fields.map(
                (f) =>
                  `${f.name}: ${f.type}${f.required ? " (required)" : ""}${f.notes ? ` — ${f.notes}` : ""}`,
              )}
            />
            <List title="Validation rules" items={ent.validationRules} />
            <List title="Lifecycle" items={ent.lifecycle} />
            <List title="Relationships" items={ent.relationshipIds} />
            <List title="Business rules" items={ent.businessRuleIds} />
          </StudioCard>
        ))}
      </div>
    </div>
  );
}

export function RelationshipsPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  const nameOf = (id: string) =>
    current.entities.find((e) => e.id === id)?.name ?? id;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Structure"
        title="Relationships"
        description="Typed associations between domain artifacts — no storage semantics."
      />
      {current.relationships.length === 0 ? (
        <p className="text-[13px] text-stone-500">No relationships derived.</p>
      ) : (
        <div className="space-y-3">
          {current.relationships.map((rel) => (
            <StudioCard key={rel.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{rel.id}</Pill>
                <Pill>{rel.type.replace(/_/g, " ")}</Pill>
              </div>
              <p className="mt-3 text-[15px] text-stone-50">
                {nameOf(rel.fromEntityId)} → {nameOf(rel.toEntityId)}
              </p>
              <p className="mt-1 text-[13px] text-stone-400">{rel.label}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field
                  label="Requirements"
                  value={rel.relatedRequirements.join(", ") || "—"}
                />
                <Field
                  label="Use cases"
                  value={rel.relatedUseCases.join(", ") || "—"}
                />
              </div>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function BusinessRulesPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Constraints"
        title="Business rules"
        description="Every rule cites at least one Requirement or Use Case."
      />
      {current.businessRules.length === 0 ? (
        <p className="text-[13px] text-stone-500">No business rules extracted.</p>
      ) : (
        <div className="space-y-3">
          {current.businessRules.map((rule) => (
            <StudioCard key={rule.id}>
              <Pill>{rule.id}</Pill>
              <p className="mt-3 text-[14px] text-stone-100">{rule.statement}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field
                  label="Requirements"
                  value={rule.relatedRequirements.join(", ") || "—"}
                />
                <Field
                  label="Use cases"
                  value={rule.relatedUseCases.join(", ") || "—"}
                />
                <Field
                  label="Entities"
                  value={rule.relatedEntityIds.join(", ") || "—"}
                />
              </div>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

function MessagingList({
  title,
  description,
  items,
}: {
  title: string;
  description: string;
  items: Array<{
    id: string;
    name: string;
    description: string;
    relatedRequirements: string[];
    relatedUseCases: string[];
    relatedEntityIds: string[];
    readModel?: string;
  }>;
}) {
  return (
    <div className="space-y-6">
      <PanelTitle eyebrow="Messaging" title={title} description={description} />
      {items.length === 0 ? (
        <p className="text-[13px] text-stone-500">None discovered.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <StudioCard key={item.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{item.id}</Pill>
                {item.readModel ? <Pill>{item.readModel}</Pill> : null}
              </div>
              <p className="mt-3 text-[15px] text-stone-50">{item.name}</p>
              <p className="mt-2 text-[13px] text-stone-400">
                {item.description}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field
                  label="Requirements"
                  value={item.relatedRequirements.join(", ") || "—"}
                />
                <Field
                  label="Use cases"
                  value={item.relatedUseCases.join(", ") || "—"}
                />
                <Field
                  label="Entities"
                  value={item.relatedEntityIds.join(", ") || "—"}
                />
              </div>
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function EventsPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <MessagingList
      title="Domain events"
      description="State transitions implied by Use Cases."
      items={current.events}
    />
  );
}

export function CommandsPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <MessagingList
      title="Commands"
      description="Intentional actions grounded in Use Cases."
      items={current.commands}
    />
  );
}

export function QueriesPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <MessagingList
      title="Queries"
      description="Read models and queries implied by Use Cases."
      items={current.queries}
    />
  );
}

export function ContextsPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Boundaries"
        title="Bounded contexts"
        description="Clusters of related entities and use cases, plus the context map."
      />
      <div className="space-y-3">
        {current.boundedContexts.map((ctx) => (
          <StudioCard key={ctx.id}>
            <Pill>{ctx.id}</Pill>
            <p className="mt-3 text-[15px] text-stone-50">{ctx.name}</p>
            <p className="mt-2 text-[13px] text-stone-400">{ctx.description}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field
                label="Entities"
                value={ctx.entityIds.join(", ") || "—"}
              />
              <Field
                label="Use cases"
                value={ctx.useCaseIds.join(", ") || "—"}
              />
            </div>
          </StudioCard>
        ))}
      </div>
      <PanelTitle
        eyebrow="Map"
        title="Context map"
        description="How contexts interact via events, commands, and queries."
      />
      {current.contextMap.length === 0 ? (
        <p className="text-[13px] text-stone-500">
          No cross-context interactions detected.
        </p>
      ) : (
        <div className="space-y-3">
          {current.contextMap.map((link) => (
            <StudioCard key={link.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{link.via}</Pill>
                <Pill>{link.artifactId}</Pill>
              </div>
              <p className="mt-3 text-[14px] text-stone-100">
                {link.fromContextId} → {link.toContextId}
              </p>
              <p className="mt-1 text-[13px] text-stone-400">{link.label}</p>
            </StudioCard>
          ))}
        </div>
      )}
      {current.modules.length > 0 ? (
        <>
          <PanelTitle
            eyebrow="Modules"
            title="Domain modules"
            description="Module groupings within bounded contexts."
          />
          <div className="space-y-3">
            {current.modules.map((mod) => (
              <StudioCard key={mod.id}>
                <p className="text-[15px] text-stone-50">{mod.name}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Context" value={mod.boundedContextId} />
                  <Field
                    label="Entities"
                    value={mod.entityIds.join(", ") || "—"}
                  />
                </div>
              </StudioCard>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ErDiagramPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Diagram"
        title="ER diagram"
        description="Mermaid ER syntax generated from entities and relationships."
      />
      <StudioCard>
        <pre className="overflow-x-auto whitespace-pre-wrap text-[12px] leading-relaxed text-stone-300">
          {current.erDiagramMermaid}
        </pre>
      </StudioCard>
    </div>
  );
}

export function ValidationPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Quality"
        title="Validation"
        description="Issues are surfaced, never silently rewritten."
      />
      {current.validation.length === 0 ? (
        <p className="text-[13px] text-stone-500">No validation issues.</p>
      ) : (
        <div className="space-y-3">
          {current.validation.map((issue) => (
            <StudioCard key={issue.id}>
              <div className="flex flex-wrap gap-2">
                <Pill>{issue.severity}</Pill>
                <Pill>{issue.type.replace(/_/g, " ")}</Pill>
              </div>
              <p className="mt-3 text-[14px] text-stone-100">{issue.summary}</p>
              {issue.entityIds.length > 0 ? (
                <p className="mt-2 text-[12px] text-stone-500">
                  Entities: {issue.entityIds.join(", ")}
                </p>
              ) : null}
            </StudioCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function CoveragePanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;
  const c = current.coverage;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Traceability"
        title="Coverage"
        description="Requirement → Use Case → Entity chain."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricTile label="Coverage" value={`${c.coveragePercent}%`} />
        <MetricTile
          label="Reqs with entities"
          value={String(c.requirementsWithEntities.length)}
        />
        <MetricTile
          label="UCs with entities"
          value={String(c.useCasesWithEntities.length)}
        />
      </div>
      <StudioCard>
        <List
          title="Requirements without entities"
          items={
            c.requirementsWithoutEntities.length
              ? c.requirementsWithoutEntities
              : ["None"]
          }
        />
        <List
          title="Use cases without entities"
          items={
            c.useCasesWithoutEntities.length
              ? c.useCasesWithoutEntities
              : ["None"]
          }
        />
      </StudioCard>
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
  data: DomainModelOverview;
  comment: string;
  onCommentChange: (value: string) => void;
  onPostComment: () => void;
  busy: boolean;
}) {
  const current = data.current;
  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Versioning"
        title="History"
        description="Versions, approvals, comments, and package archive trail."
      />
      <div className="space-y-3">
        {data.history.map((row) => (
          <StudioCard key={row.id}>
            <div className="flex flex-wrap items-center gap-2">
              <Pill>{`v${row.version}`}</Pill>
              <Pill>{row.status}</Pill>
            </div>
            <p className="mt-2 text-[12px] text-stone-500">
              Created {new Date(row.createdAt).toLocaleString()}
              {row.approvedAt
                ? ` · Approved ${new Date(row.approvedAt).toLocaleString()}`
                : ""}
            </p>
          </StudioCard>
        ))}
      </div>
      {current ? (
        <>
          <StudioCard>
            <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
              Event log
            </p>
            <ul className="mt-3 space-y-2">
              {[...current.history].reverse().map((evt) => (
                <li key={evt.id} className="text-[13px] text-stone-400">
                  <span className="text-stone-200">{evt.action}</span> — {evt.note}{" "}
                  <span className="text-stone-600">
                    ({new Date(evt.createdAt).toLocaleString()})
                  </span>
                </li>
              ))}
            </ul>
          </StudioCard>
          <StudioCard>
            <p className="text-[11px] uppercase tracking-[0.14em] text-stone-600">
              Comments
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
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
            <div className="mt-4 space-y-3">
              {current.comments.map((c) => (
                <div key={c.id}>
                  <p className="text-[13px] text-stone-300">{c.body}</p>
                  <p className="mt-1 text-[11px] text-stone-600">
                    {new Date(c.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </StudioCard>
        </>
      ) : null}
    </div>
  );
}

export function ExportPanel({
  current,
}: {
  current: DomainModelPackagePayload | null;
}) {
  if (!current) return <Empty />;

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(current, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `domain-model-v${current.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadEr = () => {
    const body = `# Domain Model ER — v${current.version}\n\n\`\`\`mermaid\n${current.erDiagramMermaid}\n\`\`\`\n`;
    const blob = new Blob([body], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `domain-model-er-v${current.version}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PanelTitle
        eyebrow="Export"
        title="Export center"
        description="JSON package and Mermaid ER markdown — domain only, no SQL or Prisma."
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadJson}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          Export JSON
        </button>
        <button
          type="button"
          onClick={downloadEr}
          className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          Export ER (Markdown)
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
      Generate a Domain Model Package first.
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
