"use client";

import { useEffect, useMemo, useState } from "react";
import { getBlueprint } from "@/lib/actions/brain";
import type { BlueprintPayload } from "@/lib/brain/types";
import { DashboardSkeleton, EmptyState } from "./studio/ui";
import { OsShell } from "@/components/product/os-shell";
import { ContextRail } from "@/components/product/context-rail";
import { SystemStatusBar } from "@/components/product/system-status-bar";
import { CommandCenterView } from "@/components/product/command-center-view";
import { getLiveOsOverview } from "@/lib/product/actions";
import type { LiveOsOverview } from "@/lib/product/types";
import { BlueprintStudio } from "./studio/BlueprintStudio";
import { BlueprintIntelligence } from "./intelligence/BlueprintIntelligence";
import { RequirementsEngineView } from "./requirements/RequirementsEngineView";
import { UseCasesEngineView } from "./use-cases/UseCasesEngineView";
import { DomainModelEngineView } from "./domain-model/DomainModelEngineView";
import { EngineeringBrainView } from "./engineering/EngineeringBrainView";
import { BuildPlannerView } from "./build-planner/BuildPlannerView";
import { ProductGeneratorView } from "./product-generator/ProductGeneratorView";
import { UniversalArtifactGeneratorView } from "./universal-artifact-generator/UniversalArtifactGeneratorView";
import { BackendPackageView } from "./backend-package/BackendPackageView";
import { DatabasePackageView } from "./database-package/DatabasePackageView";
import { ApiPackageView } from "./api-package/ApiPackageView";
import { FrontendPackageView } from "./frontend-package/FrontendPackageView";
import { QaPackageView } from "./qa-package/QaPackageView";
import { ProjectAssemblyView } from "./project-assembly/ProjectAssemblyView";
import { CursorPackageView } from "./cursor-package/CursorPackageView";
import { ClaudePackageView } from "./claude-package/ClaudePackageView";
import { GitHubPackageView } from "./github-package/GitHubPackageView";
import { PackageOrchestratorView } from "./package-orchestrator/PackageOrchestratorView";
import { ControlCenterView } from "./control-center/ControlCenterView";
import { KnowledgeGraphView } from "./knowledge-graph/KnowledgeGraphView";
import { ExecutionOsView } from "./execution-os/ExecutionOsView";
import { ExecutionSandboxView } from "./execution-sandbox/ExecutionSandboxView";
import { BuildAgentView } from "./build-agent/BuildAgentView";
import { AiFactoryView } from "./ai-factory/AiFactoryView";
import { ImplementationFactoryView } from "./implementation-factory/ImplementationFactoryView";
import { ProductionFactoryView } from "./production-factory/ProductionFactoryView";
import {
  CUSTOMER_MODE_GATE_MESSAGE,
  filterNavGroupsForCustomer,
  isBlueprintModeAllowedForCustomer,
} from "@/lib/brain/customer-mode-gate";

type BlueprintViewProps = {
  projectId: string;
};

type Mode =
  | "command_center"
  | "studio"
  | "intelligence"
  | "requirements"
  | "use_cases"
  | "domain_model"
  | "engineering"
  | "build_planner"
  | "product_generator"
  | "universal_artifact"
  | "backend_package"
  | "database_package"
  | "api_package"
  | "frontend_package"
  | "qa_package"
  | "project_specification"
  | "cursor_package"
  | "claude_package"
  | "github_package"
  | "package_orchestrator"
  | "control_center"
  | "knowledge_graph"
  | "execution_os"
  | "execution_sandbox"
  | "build_agent"
  | "ai_factory"
  | "implementation_factory"
  | "production_factory";

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: Mode; label: string; next?: string }>;
}> = [
  {
    label: "Home",
    items: [
      {
        id: "command_center",
        label: "Command Center",
        next: "Clear the top blocker or advance the active lifecycle stage",
      },
    ],
  },
  {
    label: "Blueprint",
    items: [
      { id: "studio", label: "Studio", next: "Open Intelligence for scores" },
      { id: "intelligence", label: "Intelligence", next: "Generate Requirements" },
      { id: "requirements", label: "Requirements", next: "Derive Use Cases" },
      { id: "use_cases", label: "Use Cases", next: "Build Domain Model" },
      { id: "domain_model", label: "Domain Model", next: "Run Engineering Brain" },
      { id: "engineering", label: "Engineering", next: "Open Build Planner" },
    ],
  },
  {
    label: "Build",
    items: [
      { id: "build_planner", label: "Build Planner" },
      { id: "product_generator", label: "Product Generator" },
      { id: "universal_artifact", label: "Artifacts" },
      { id: "backend_package", label: "Backend" },
      { id: "database_package", label: "Database" },
      { id: "api_package", label: "API" },
      { id: "frontend_package", label: "Frontend" },
      { id: "qa_package", label: "QA" },
      { id: "project_specification", label: "Specification" },
    ],
  },
  {
    label: "Agents",
    items: [
      { id: "cursor_package", label: "Cursor" },
      { id: "claude_package", label: "Claude" },
      { id: "github_package", label: "GitHub" },
      { id: "package_orchestrator", label: "Orchestrator" },
    ],
  },
  {
    label: "Operate",
    items: [
      { id: "control_center", label: "Control Center" },
      { id: "knowledge_graph", label: "Knowledge" },
      { id: "execution_os", label: "Execution OS" },
      { id: "execution_sandbox", label: "Sandbox" },
      { id: "build_agent", label: "Build Agent" },
      { id: "ai_factory", label: "AI Factory" },
      { id: "implementation_factory", label: "Implementation" },
      { id: "production_factory", label: "Production" },
    ],
  },
];

const MODE_HINTS: Partial<Record<Mode, string>> = {
  command_center: "Live operational home — next action from real state",
  studio: "Review and approve Blueprint sections",
  control_center: "Monitor workers, sprints, and gates",
  ai_factory: "Launch continuous multi-agent runtime",
  execution_os: "Supervise worker trust and recovery",
  knowledge_graph: "Reuse engineering memory across projects",
  implementation_factory: "Generate and validate implementation modules",
  production_factory: "Assemble deployment readiness packages",
};

const COMMAND_TABS = new Set([
  "conversations",
  "inbox",
  "activity",
  "replay",
  "search",
  "knowledge",
]);

export function BlueprintView({ projectId }: BlueprintViewProps) {
  const [blueprint, setBlueprint] = useState<BlueprintPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>("command_center");
  const [mobileNav, setMobileNav] = useState(false);
  const [live, setLive] = useState<LiveOsOverview | null>(null);
  const [commandTab, setCommandTab] = useState<
    | "home"
    | "activity"
    | "inbox"
    | "conversations"
    | "replay"
    | "search"
    | "knowledge"
  >("home");

  const customerNav = useMemo(
    () => filterNavGroupsForCustomer(NAV_GROUPS),
    [],
  );
  const flatItems = useMemo(
    () => customerNav.flatMap((g) => g.items),
    [customerNav],
  );
  const activeMeta = flatItems.find((i) => i.id === mode);

  const navigate = (id: string) => {
    if (COMMAND_TABS.has(id)) {
      if (!isBlueprintModeAllowedForCustomer("command_center")) return;
      setMode("command_center");
      setCommandTab(id as typeof commandTab);
      return;
    }
    if (!isBlueprintModeAllowedForCustomer(id)) return;
    if (id === "command_center") {
      setMode("command_center");
      setCommandTab("home");
      return;
    }
    setMode(id as Mode);
  };

  useEffect(() => {
    let cancelled = false;
    void getBlueprint(projectId)
      .then((data) => {
        if (cancelled) return;
        if (!data?.business) {
          setError("Blueprint is not ready yet.");
          setBlueprint(null);
          setLoading(false);
          return;
        }
        setBlueprint(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load Blueprint.",
        );
        setBlueprint(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    void getLiveOsOverview(projectId)
      .then((data) => {
        if (!cancelled) setLive(data);
      })
      .catch(() => {
        if (!cancelled) setLive(null);
      });
    const timer = window.setInterval(() => {
      void getLiveOsOverview(projectId)
        .then((data) => {
          if (!cancelled) setLive(data);
        })
        .catch(() => {
          /* keep last good snapshot */
        });
    }, 12_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [projectId]);

  if (customerNav.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <EmptyState
          title="Modules unavailable"
          description={CUSTOMER_MODE_GATE_MESSAGE}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#05060a]">
        <DashboardSkeleton />
      </div>
    );
  }

  if (error || !blueprint) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#05060a] px-6">
        <EmptyState
          title="Blueprint not ready"
          description={
            error ??
            "Complete the interview so N0RO can synthesize a Blueprint for this project."
          }
        />
      </div>
    );
  }

  const can = (m: Mode) =>
    mode === m && isBlueprintModeAllowedForCustomer(m);

  const context = (
    <ContextRail
      title="Operating context"
      state={live?.systemHealth.label ?? activeMeta?.label ?? mode}
      facts={[
        { label: "Project", value: blueprint.startupName },
        { label: "Module", value: activeMeta?.label ?? mode },
        {
          label: "Sprint",
          value: live?.currentSprint ?? "—",
        },
        {
          label: "Workers",
          value: live ? `${live.workersOnline} online` : "—",
        },
        {
          label: "Focus",
          value: MODE_HINTS[mode] ?? "Inspect live package state",
        },
      ]}
      blockers={live?.blockers?.slice(0, 5)}
      nextAction={
        live?.nextAction ??
        activeMeta?.next ??
        "Advance the next package in the Operate group when prerequisites are green."
      }
    />
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/[0.08] bg-[#05060a]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-white">
            {blueprint.startupName}
          </p>
          <p className="truncate text-[11px] text-[#6b7280]">
            {activeMeta?.label}
            {live ? ` · ${live.systemHealth.label}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNav((v) => !v)}
          className="rounded-full border border-white/[0.08] px-3 py-1.5 text-[12px] text-[#c4c2d0]"
        >
          Modules
        </button>
      </div>
      {mobileNav ? (
        <div className="border-b border-white/[0.08] bg-[#090b11] px-4 py-3 lg:hidden">
          {customerNav.map((g) => (
            <div key={g.label} className="mb-3">
              <p className="mb-1 text-[10px] uppercase tracking-wider text-[#6b7280]">
                {g.label}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {g.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigate(item.id);
                      setMobileNav(false);
                    }}
                    className={`rounded-full px-3 py-1.5 text-[12px] ${
                      mode === item.id
                        ? "bg-gradient-to-r from-[#a855f7] to-[#6ea8ff] text-white"
                        : "border border-white/[0.08] text-[#9b98a8]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <OsShell
        projectName={blueprint.startupName}
        activeId={mode}
        groups={customerNav}
        onNavigate={navigate}
        context={context}
        statusBar={
          <SystemStatusBar
            live={live}
            onOpenSearch={() => {
              navigate("search");
            }}
          />
        }
      >
        {can("command_center") ? (
          <CommandCenterView
            projectId={projectId}
            onNavigate={navigate}
            live={live}
            onLive={setLive}
            initialTab={commandTab}
            onTabChange={setCommandTab}
          />
        ) : null}
        {can("studio") ? <BlueprintStudio blueprint={blueprint} /> : null}
        {can("intelligence") ? (
          <BlueprintIntelligence projectId={projectId} />
        ) : null}
        {can("requirements") ? (
          <RequirementsEngineView projectId={projectId} />
        ) : null}
        {can("use_cases") ? (
          <UseCasesEngineView projectId={projectId} />
        ) : null}
        {can("domain_model") ? (
          <DomainModelEngineView projectId={projectId} />
        ) : null}
        {can("engineering") ? (
          <EngineeringBrainView projectId={projectId} />
        ) : null}
        {can("build_planner") ? (
          <BuildPlannerView projectId={projectId} />
        ) : null}
        {can("product_generator") ? (
          <ProductGeneratorView projectId={projectId} />
        ) : null}
        {can("universal_artifact") ? (
          <UniversalArtifactGeneratorView projectId={projectId} />
        ) : null}
        {can("backend_package") ? (
          <BackendPackageView projectId={projectId} />
        ) : null}
        {can("database_package") ? (
          <DatabasePackageView projectId={projectId} />
        ) : null}
        {can("api_package") ? (
          <ApiPackageView projectId={projectId} />
        ) : null}
        {can("frontend_package") ? (
          <FrontendPackageView projectId={projectId} />
        ) : null}
        {can("qa_package") ? (
          <QaPackageView projectId={projectId} />
        ) : null}
        {can("project_specification") ? (
          <ProjectAssemblyView projectId={projectId} />
        ) : null}
        {can("cursor_package") ? (
          <CursorPackageView projectId={projectId} />
        ) : null}
        {can("claude_package") ? (
          <ClaudePackageView projectId={projectId} />
        ) : null}
        {can("github_package") ? (
          <GitHubPackageView projectId={projectId} />
        ) : null}
        {can("package_orchestrator") ? (
          <PackageOrchestratorView projectId={projectId} />
        ) : null}
        {can("control_center") ? (
          <ControlCenterView projectId={projectId} />
        ) : null}
        {can("knowledge_graph") ? (
          <KnowledgeGraphView projectId={projectId} />
        ) : null}
        {can("execution_os") ? (
          <ExecutionOsView projectId={projectId} />
        ) : null}
        {can("execution_sandbox") ? (
          <ExecutionSandboxView projectId={projectId} />
        ) : null}
        {can("build_agent") ? (
          <BuildAgentView projectId={projectId} />
        ) : null}
        {can("ai_factory") ? (
          <AiFactoryView projectId={projectId} />
        ) : null}
        {can("implementation_factory") ? (
          <ImplementationFactoryView projectId={projectId} />
        ) : null}
        {can("production_factory") ? (
          <ProductionFactoryView projectId={projectId} />
        ) : null}
      </OsShell>
    </>
  );
}
