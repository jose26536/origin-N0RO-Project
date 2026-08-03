"use client";

import type { BlueprintPayload } from "@/lib/brain/types";
import { ArchitectureFlow, ErDiagram, GanttTimeline } from "./diagrams";
import { MetricTile, PanelTitle, PriorityBadge, ScoreGauge, StudioCard } from "./ui";
import { computeReadinessScores } from "./scores";

export function OverviewWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const scores = computeReadinessScores(blueprint);
  return (
    <div className="space-y-8">
      <PanelTitle
        eyebrow="Global score"
        title="Startup readiness"
        description="Derived from the Blueprint — business depth, product completeness, architecture, and delivery readiness."
      />
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-8">
        {(
          [
            ["Overall", scores.overall],
            ["Business", scores.business],
            ["Technology", scores.technology],
            ["UX", scores.ux],
            ["Security", scores.security],
            ["Scalability", scores.scalability],
            ["Funding", scores.funding],
            ["Launch", scores.launch],
          ] as const
        ).map(([label, value]) => (
          <ScoreGauge key={label} label={label} value={value} />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricTile
          label="Features"
          value={String(blueprint.technical?.recommendedFeatures.length ?? 0)}
          hint="Prioritized for v1"
        />
        <MetricTile
          label="Screens"
          value={String(blueprint.product?.applicationPages.length ?? 0)}
          hint="Application map"
        />
        <MetricTile
          label="Fixed price"
          value={
            blueprint.pricing
              ? new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: blueprint.pricing.currency,
                  maximumFractionDigits: 0,
                }).format(blueprint.pricing.estimatedFixedPrice)
              : "—"
          }
          hint="From Brain pricing"
        />
      </div>
    </div>
  );
}

export function BusinessWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const business = blueprint.business;
  if (!business) return <Empty />;
  const scores = computeReadinessScores(blueprint);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <MetricTile label="Business score" value={`${scores.business}`} hint="From Blueprint depth" />
        <MetricTile label="Funding readiness" value={`${scores.funding}`} hint="Investor posture" />
        <MetricTile
          label="Features captured"
          value={String(blueprint.technical?.recommendedFeatures.length ?? 0)}
          hint="Prioritized backlog"
        />
      </div>
      <StudioCard>
        <PanelTitle title="Executive summary" />
        <p className="text-[15px] leading-relaxed text-stone-300">
          {business.businessSummary}
        </p>
      </StudioCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Problem" />
          <p className="text-[15px] leading-relaxed text-stone-300">{business.problem}</p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Solution" />
          <p className="text-[15px] leading-relaxed text-stone-300">{business.solution}</p>
        </StudioCard>
      </div>
      <StudioCard>
        <PanelTitle title="ICP" description="Ideal customer profile" />
        <div className="flex flex-wrap gap-2">
          {business.targetCustomers.map((item) => (
            <span
              key={item}
              className="rounded-full bg-white/[0.04] px-3 py-1.5 text-[13px] text-stone-300 ring-1 ring-white/10"
            >
              {item}
            </span>
          ))}
        </div>
      </StudioCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Business model" />
          <p className="text-[15px] leading-relaxed text-stone-300">
            {business.businessModel}
          </p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Market opportunity" />
          <p className="text-[15px] leading-relaxed text-stone-300">
            {business.marketOpportunity}
          </p>
        </StudioCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Business risks" />
          <ul className="space-y-2">
            {business.risks.map((risk) => (
              <li key={risk} className="flex gap-3 text-[14px] text-stone-300">
                <span className="mt-2 h-1 w-1 rounded-full bg-stone-500" />
                {risk}
              </li>
            ))}
          </ul>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Recommendations" />
          <ul className="space-y-2">
            {business.recommendations.map((item) => (
              <li key={item} className="flex gap-3 text-[14px] text-stone-300">
                <span className="mt-2 h-1 w-1 rounded-full bg-stone-500" />
                {item}
              </li>
            ))}
          </ul>
        </StudioCard>
      </div>
    </div>
  );
}

export function ProductWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const roles = blueprint.technical?.userRoles ?? [];
  if (!blueprint.technical) return <Empty />;

  return (
    <div className="space-y-6">
      <PanelTitle
        title="Feature system"
        description={blueprint.technical.platformStrategy}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {features.map((feature) => (
          <StudioCard key={feature.name}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[15px] text-stone-100">{feature.name}</p>
              <PriorityBadge priority={feature.priority} />
            </div>
            <p className="text-[14px] leading-relaxed text-stone-400">
              {feature.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[12px] text-[#9b98a8]">
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1">
                Priority {feature.priority}
              </span>
              {feature.priority === "P2" ? (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1">
                  Deferred to v1.1+
                </span>
              ) : (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1">
                  Planned for v1
                </span>
              )}
            </div>
          </StudioCard>
        ))}
      </div>
      <StudioCard>
        <PanelTitle title="User roles" />
        <div className="grid gap-4 sm:grid-cols-3">
          {roles.map((role) => (
            <div key={role.role} className="rounded-xl bg-white/[0.03] p-4">
              <p className="text-stone-100">{role.role}</p>
              <p className="mt-2 text-[12px] leading-relaxed text-stone-500">
                {role.permissions.join(" · ")}
              </p>
            </div>
          ))}
        </div>
      </StudioCard>
    </div>
  );
}

export function UxWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const product = blueprint.product;
  if (!product) return <Empty />;

  return (
    <div className="space-y-6">
      <StudioCard>
        <PanelTitle title="Application map" />
        <div className="flex flex-wrap gap-3">
          {product.applicationPages.map((page, index) => (
            <div key={page.name} className="flex items-center gap-3">
              <div className="rounded-xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
                <p className="text-[13px] text-stone-100">{page.name}</p>
              </div>
              {index < product.applicationPages.length - 1 ? (
                <span className="text-stone-600">→</span>
              ) : null}
            </div>
          ))}
        </div>
      </StudioCard>

      <StudioCard>
        <PanelTitle title="Navigation flow" />
        <div className="space-y-3">
          {product.navigationStructure.map((nav) => (
            <div
              key={nav.label}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.03] px-4 py-3"
            >
              <span className="text-[14px] text-stone-100">{nav.label}</span>
              {(nav.children ?? []).map((child) => (
                <span
                  key={child}
                  className="rounded-full bg-stone-900 px-2.5 py-1 text-[12px] text-stone-400 ring-1 ring-white/10"
                >
                  {child}
                </span>
              ))}
            </div>
          ))}
        </div>
      </StudioCard>

      <div className="grid gap-4 lg:grid-cols-2">
        {product.applicationPages.map((page) => (
          <StudioCard key={page.name}>
            <p className="text-[15px] text-stone-100">{page.name}</p>
            <p className="mt-2 text-[14px] text-stone-400">{page.purpose}</p>
            <div className="mt-4 space-y-2 text-[12px]">
              <p className="text-stone-500">Primary actions</p>
              <div className="flex flex-wrap gap-2">
                {page.primaryActions.map((action) => (
                  <span
                    key={action}
                    className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-950"
                  >
                    {action}
                  </span>
                ))}
              </div>
              <p className="pt-2 text-stone-500">Empty state</p>
              <p className="text-stone-400">
                Guide the user toward “{page.primaryActions[0] ?? "Get started"}”
                with a single calm prompt.
              </p>
            </div>
          </StudioCard>
        ))}
      </div>

      <StudioCard>
        <PanelTitle title="UX recommendations" />
        <ul className="space-y-2">
          {product.uxRecommendations.map((item) => (
            <li key={item} className="flex gap-3 text-[14px] text-stone-300">
              <span className="mt-2 h-1 w-1 rounded-full bg-stone-500" />
              {item}
            </li>
          ))}
        </ul>
      </StudioCard>
    </div>
  );
}

export function ArchitectureWorkspace({
  blueprint,
}: {
  blueprint: BlueprintPayload;
}) {
  const architecture = blueprint.architecture;
  if (!architecture) return <Empty />;

  const nodes = [
    { id: "browser", label: "Browser" },
    { id: "web", label: architecture.frontendStack[0] ?? "Web App" },
    { id: "api", label: "API Layer" },
    {
      id: "backend",
      label: architecture.backendStack[0] ?? "Backend",
    },
    {
      id: "data",
      label:
        architecture.backendStack.find((s) => /postgres|sql|prisma/i.test(s)) ??
        "Database",
    },
    ...(architecture.payments && !/no payment/i.test(architecture.payments)
      ? [{ id: "stripe", label: "Payments" }]
      : []),
    ...(/storage|s3|object/i.test(architecture.storage)
      ? [{ id: "storage", label: "Storage" }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <StudioCard>
        <PanelTitle title="System topology" />
        <ArchitectureFlow nodes={nodes} />
      </StudioCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Frontend" />
          <ChipList items={architecture.frontendStack} />
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Backend" />
          <ChipList items={architecture.backendStack} />
        </StudioCard>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Authentication" />
          <p className="text-[14px] leading-relaxed text-stone-300">
            {architecture.authentication}
          </p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Payments" />
          <p className="text-[14px] leading-relaxed text-stone-300">
            {architecture.payments}
          </p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Storage" />
          <p className="text-[14px] leading-relaxed text-stone-300">
            {architecture.storage}
          </p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Notifications" />
          <p className="text-[14px] leading-relaxed text-stone-300">
            {architecture.notifications}
          </p>
        </StudioCard>
      </div>
      <StudioCard>
        <PanelTitle title="Folder structure" />
        <pre className="overflow-x-auto rounded-xl bg-black/40 p-4 font-mono text-[12px] leading-relaxed text-stone-400">
          {architecture.folderStructure.join("\n")}
        </pre>
      </StudioCard>
    </div>
  );
}

export function DatabaseWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const database = blueprint.database;
  if (!database) return <Empty />;

  const prismaExport = database.tables
    .map((table) => {
      const fields = table.columns
        .map((c) => `  ${c.name} ${c.type}`)
        .join("\n");
      return `model ${toPascal(table.name)} {\n${fields}\n}`;
    })
    .join("\n\n");

  const sqlExport = database.tables
    .map((table) => {
      const cols = table.columns
        .map((c) => `  ${c.name} ${c.type.toUpperCase()}`)
        .join(",\n");
      return `CREATE TABLE ${table.name} (\n${cols}\n);`;
    })
    .join("\n\n");

  const mermaid = [
    "erDiagram",
    ...database.relationships.map(
      (rel) => `  ${rel.from} ||--o{ ${rel.to} : "${rel.type}"`,
    ),
  ].join("\n");

  return (
    <div className="space-y-6">
      <StudioCard>
        <PanelTitle title="ER diagram" />
        <ErDiagram tables={database.tables} relationships={database.relationships} />
      </StudioCard>
      <div className="grid gap-4 lg:grid-cols-2">
        {database.tables.map((table) => (
          <StudioCard key={table.name}>
            <p className="font-mono text-[14px] text-stone-100">{table.name}</p>
            <p className="mt-1 text-[13px] text-stone-500">{table.purpose}</p>
            <div className="mt-4 space-y-1">
              {table.columns.map((column) => (
                <div
                  key={column.name}
                  className="flex justify-between gap-3 text-[12px]"
                >
                  <span className="text-stone-300">{column.name}</span>
                  <span className="text-stone-600">
                    {column.type}
                    {column.notes ? ` · ${column.notes}` : ""}
                  </span>
                </div>
              ))}
            </div>
          </StudioCard>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Indexes" />
          <Bullet items={database.indexingNotes} />
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Constraints & rules" />
          <Bullet items={database.dataRules} />
        </StudioCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ExportBlock title="Prisma" content={prismaExport} />
        <ExportBlock title="SQL" content={sqlExport} />
        <ExportBlock title="Mermaid" content={mermaid} />
      </div>
    </div>
  );
}

export function ApiWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const api = blueprint.api;
  if (!api) return <Empty />;

  const modules = groupEndpoints(api.endpoints);

  return (
    <div className="space-y-6">
      <StudioCard>
        <PanelTitle title="REST module map" />
        <div className="flex flex-wrap gap-3">
          {Object.keys(modules).map((moduleName) => (
            <div
              key={moduleName}
              className="rounded-xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10"
            >
              <p className="text-[13px] text-stone-100">{moduleName}</p>
              <p className="mt-1 text-[11px] text-stone-500">
                {modules[moduleName].length} endpoints
              </p>
            </div>
          ))}
        </div>
      </StudioCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Authentication flow" />
          <ArchitectureFlow
            nodes={[
              { id: "client", label: "Client" },
              { id: "auth", label: "Auth" },
              { id: "token", label: "Session" },
              { id: "api", label: "Protected API" },
            ]}
          />
          <p className="mt-4 text-[14px] text-stone-400">{api.authModel}</p>
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Contract" />
          <p className="text-[14px] text-stone-300">{api.versioning}</p>
          <p className="mt-3 text-[14px] text-stone-400">{api.errorStrategy}</p>
        </StudioCard>
      </div>

      {Object.entries(modules).map(([moduleName, endpoints]) => (
        <StudioCard key={moduleName}>
          <PanelTitle title={moduleName} eyebrow="Module" />
          <div className="space-y-3">
            {endpoints.map((endpoint) => (
              <div
                key={`${endpoint.method}-${endpoint.path}`}
                className="rounded-xl bg-black/30 px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-stone-950">
                    {endpoint.method}
                  </span>
                  <span className="font-mono text-[13px] text-stone-200">
                    {endpoint.path}
                  </span>
                  <span className="text-[11px] text-stone-500">
                    {endpoint.auth ? "Auth required" : "Public"}
                  </span>
                </div>
                <p className="mt-2 text-[13px] text-stone-400">
                  {endpoint.description}
                </p>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-[#0a0a0a] p-3 font-mono text-[11px] text-stone-500">
{`{
  "ok": true,
  "data": { "id": "…" }
}`}
                </pre>
              </div>
            ))}
          </div>
        </StudioCard>
      ))}
    </div>
  );
}

export function RoadmapWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const roadmap = blueprint.roadmap;
  if (!roadmap) return <Empty />;

  return (
    <div className="space-y-6">
      <StudioCard>
        <PanelTitle
          title="Delivery timeline"
          description={roadmap.estimatedTimeline}
        />
        <GanttTimeline phases={roadmap.phases} />
      </StudioCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Milestones" />
          <Bullet items={roadmap.milestones} />
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Recommended team" />
          <div className="space-y-3">
            {roadmap.recommendedTeam.map((member) => (
              <div
                key={member.role}
                className="flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-[14px] text-stone-100">
                    {member.count}× {member.role}
                  </p>
                  <p className="text-[12px] text-stone-500">{member.focus}</p>
                </div>
              </div>
            ))}
          </div>
        </StudioCard>
      </div>
    </div>
  );
}

export function PricingWorkspace({ blueprint }: { blueprint: BlueprintPayload }) {
  const pricing = blueprint.pricing;
  if (!pricing) return <Empty />;

  const base = pricing.estimatedFixedPrice;
  const scenarios = [
    { name: "Scenario A · Lean", amount: Math.round(base * 0.85) },
    { name: "Scenario B · Recommended", amount: base },
    { name: "Scenario C · Accelerated", amount: Math.round(base * 1.18) },
  ];

  const deposit = Math.round(base * 0.3);
  const tax = Math.round(base * 0.2);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Estimated cost"
          value={money(base, pricing.currency)}
        />
        <MetricTile label="Deposit" value={money(deposit, pricing.currency)} />
        <MetricTile label="Tax (est.)" value={money(tax, pricing.currency)} />
        <MetricTile
          label="Remaining"
          value={money(base + tax - deposit, pricing.currency)}
        />
      </div>

      <StudioCard>
        <PanelTitle title="Cost breakdown" />
        <div className="space-y-2">
          {pricing.priceBreakdown.map((row) => (
            <div
              key={row.item}
              className="flex items-center justify-between border-b border-white/[0.04] py-3 text-[14px]"
            >
              <span className="text-stone-300">{row.item}</span>
              <span className="tabular-nums text-stone-100">
                {money(row.amount, pricing.currency)}
              </span>
            </div>
          ))}
        </div>
      </StudioCard>

      <div className="grid gap-4 lg:grid-cols-3">
        {scenarios.map((scenario, index) => (
          <StudioCard
            key={scenario.name}
            className={index === 1 ? "ring-1 ring-stone-200/30" : ""}
          >
            <p className="text-[12px] uppercase tracking-[0.14em] text-stone-500">
              {scenario.name}
            </p>
            <p className="mt-3 font-display text-[2rem] text-stone-50">
              {money(scenario.amount, pricing.currency)}
            </p>
          </StudioCard>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <StudioCard>
          <PanelTitle title="Assumptions" />
          <Bullet items={pricing.assumptions} />
        </StudioCard>
        <StudioCard>
          <PanelTitle title="Exclusions" />
          <Bullet items={pricing.exclusions} />
        </StudioCard>
      </div>
    </div>
  );
}

function Empty() {
  return (
    <StudioCard>
      <p className="text-[14px] text-stone-500">
        This workspace is waiting on Blueprint data.
      </p>
    </StudioCard>
  );
}

function ChipList({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full bg-white/[0.04] px-3 py-1.5 text-[13px] text-stone-300 ring-1 ring-white/10"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function Bullet({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[14px] text-stone-300">
          <span className="mt-2 h-1 w-1 rounded-full bg-stone-500" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function ExportBlock({ title, content }: { title: string; content: string }) {
  return (
    <StudioCard>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[12px] uppercase tracking-[0.14em] text-stone-500">
          Export {title}
        </p>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(content)}
          className="rounded-full px-3 py-1 text-[11px] text-stone-300 ring-1 ring-white/10"
        >
          Copy
        </button>
      </div>
      <pre className="max-h-48 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-[10px] leading-relaxed text-stone-500">
        {content}
      </pre>
    </StudioCard>
  );
}

function groupEndpoints(
  endpoints: NonNullable<BlueprintPayload["api"]>["endpoints"],
) {
  const groups: Record<string, typeof endpoints> = {};
  for (const endpoint of endpoints) {
    const parts = endpoint.path.split("/").filter(Boolean);
    const moduleName = parts[2] ?? parts[1] ?? "root";
    const label = moduleName.charAt(0).toUpperCase() + moduleName.slice(1);
    groups[label] = groups[label] ?? [];
    groups[label].push(endpoint);
  }
  return groups;
}

function toPascal(value: string) {
  return value
    .split(/[_-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
