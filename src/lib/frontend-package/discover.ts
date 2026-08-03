import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiPackagePayload } from "@/lib/api-package";
import type {
  ComponentKind,
  FrontendComponentSpec,
  FrontendLayoutSpec,
  FrontendScreenSpec,
  LayoutKind,
  NavigationSpec,
  ScreenKind,
  UserFlowSpec,
} from "./types";

/**
 * Discover frontend screens exclusively from Use Cases + API Resources.
 * Never invent screen names beyond grounded sources.
 */
export function discoverFrontendSurfaces(input: {
  useCases: UseCasesPackagePayload;
  apiPackage: ApiPackagePayload;
}): {
  screens: FrontendScreenSpec[];
  layouts: FrontendLayoutSpec[];
  components: FrontendComponentSpec[];
  navigation: NavigationSpec;
  flows: UserFlowSpec[];
} {
  const screens: FrontendScreenSpec[] = [];
  const seen = new Set<string>();

  for (const uc of input.useCases.useCases) {
    const kind = classifyScreen(uc.name, uc.goal || uc.description);
    const name = screenNameFromUseCase(uc.name);
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const relatedResources = input.apiPackage.resources.filter((r) =>
      r.useCaseIds.includes(uc.id),
    );
    const layout = layoutForKind(kind);
    screens.push({
      id: `SCR-${uc.id}`,
      name,
      kind,
      layout,
      sourceUseCaseIds: [uc.id],
      sourceResourceIds: relatedResources.map((r) => r.id),
      sourceCommandIds: relatedResources.flatMap((r) => r.commandIds),
      sourceQueryIds: relatedResources.flatMap((r) => r.queryIds),
      purpose: uc.goal || uc.description || `UI surface for ${uc.name}`,
      requiresAuth: kind !== "auth" || !/register|sign.?up/i.test(uc.name),
      permissions: relatedResources.flatMap((r) =>
        input.apiPackage.architecture.security.permissions.filter((p) =>
          p.toLowerCase().includes(r.name.toLowerCase().slice(0, 4)),
        ),
      ).length
        ? relatedResources.flatMap((r) => [`perm:${r.name.toLowerCase()}.view`])
        : [`perm:${slug(name)}.access`],
    });
  }

  // Resource-backed screens not already covered by use cases
  for (const resource of input.apiPackage.resources) {
    const listName = `${resource.name} List`;
    const detailName = `${resource.name} Details`;
    if (!seen.has(listName.toLowerCase()) && resource.operations.includes("search")) {
      seen.add(listName.toLowerCase());
      screens.push({
        id: `SCR-${resource.id}-list`,
        name: listName,
        kind: "list",
        layout: "workspace",
        sourceUseCaseIds: [...resource.useCaseIds],
        sourceResourceIds: [resource.id],
        sourceCommandIds: [...resource.commandIds],
        sourceQueryIds: [...resource.queryIds],
        purpose: `List surface for API resource ${resource.name}`,
        requiresAuth: true,
        permissions: [`perm:${resource.name.toLowerCase()}.list`],
      });
    }
    if (!seen.has(detailName.toLowerCase()) && resource.operations.includes("read")) {
      seen.add(detailName.toLowerCase());
      screens.push({
        id: `SCR-${resource.id}-detail`,
        name: detailName,
        kind: "detail",
        layout: "workspace",
        sourceUseCaseIds: [...resource.useCaseIds],
        sourceResourceIds: [resource.id],
        sourceCommandIds: [...resource.commandIds],
        sourceQueryIds: [...resource.queryIds],
        purpose: `Detail surface for API resource ${resource.name}`,
        requiresAuth: true,
        permissions: [`perm:${resource.name.toLowerCase()}.view`],
      });
    }
  }

  // Journey nodes as additional screens when labeled distinctly
  const journey = input.useCases.journey;
  if (journey?.nodes?.length) {
    for (const node of journey.nodes) {
      const raw = node.label;
      if (!raw) continue;
      const name = screenNameFromUseCase(raw);
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      screens.push({
        id: `SCR-JOURNEY-${node.id}`,
        name,
        kind: "wizard",
        layout: "wizard",
        sourceUseCaseIds: node.useCaseId ? [node.useCaseId] : [],
        sourceResourceIds: [],
        sourceCommandIds: [],
        sourceQueryIds: [],
        purpose: `Journey node: ${raw}`,
        requiresAuth: true,
        permissions: [`perm:journey.${slug(name)}`],
      });
    }
  }

  const layouts = buildLayouts(screens);
  const components = buildComponents(screens);
  const navigation = buildNavigation(screens);
  const flows = buildFlows(screens);

  return { screens, layouts, components, navigation, flows };
}

function screenNameFromUseCase(name: string): string {
  return name
    .replace(/^as an?\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function classifyScreen(name: string, description: string): ScreenKind {
  const n = `${name} ${description}`.toLowerCase();
  if (/login|sign.?in|register|sign.?up|auth|password/.test(n)) return "auth";
  if (/dashboard|home overview/.test(n)) return "dashboard";
  if (/notif/.test(n)) return "notifications";
  if (/admin|administration/.test(n)) return "admin";
  if (/analytic|report|metric/.test(n)) return "analytics";
  if (/setting|preference|profile/.test(n)) return "settings";
  if (/wizard|onboard|setup/.test(n)) return "wizard";
  if (/create|update|edit|submit|form/.test(n)) return "form";
  if (/detail|view|show/.test(n)) return "detail";
  if (/list|browse|search|manage/.test(n)) return "list";
  return "list";
}

function layoutForKind(kind: ScreenKind): LayoutKind {
  switch (kind) {
    case "auth":
      return "public";
    case "admin":
      return "admin";
    case "wizard":
      return "wizard";
    case "form":
      return "modal";
    case "dashboard":
    case "list":
    case "detail":
    case "settings":
    case "analytics":
    case "notifications":
    default:
      return "authenticated";
  }
}

function buildLayouts(screens: FrontendScreenSpec[]): FrontendLayoutSpec[] {
  const kinds = [...new Set(screens.map((s) => s.layout))];
  const labels: Record<LayoutKind, string> = {
    public: "Public Layout",
    authenticated: "Authenticated Layout",
    admin: "Admin Layout",
    workspace: "Workspace Layout",
    modal: "Modal Layout",
    wizard: "Wizard Layout",
  };
  // Ensure canonical layouts exist in architecture even if unused
  const required: LayoutKind[] = [
    "public",
    "authenticated",
    "admin",
    "workspace",
    "modal",
    "wizard",
  ];
  return required.map((kind) => ({
    id: `LAY-${kind}`,
    kind,
    name: labels[kind],
    screenIds: screens.filter((s) => s.layout === kind).map((s) => s.id),
    purpose: kinds.includes(kind)
      ? `Layout shell for ${labels[kind]} screens`
      : `Reserved ${labels[kind]} (no screens assigned yet)`,
  }));
}

function buildComponents(screens: FrontendScreenSpec[]): FrontendComponentSpec[] {
  const components: FrontendComponentSpec[] = [];
  const add = (
    kind: ComponentKind,
    name: string,
    screenIds: string[],
    purpose: string,
  ) => {
    if (!screenIds.length) return;
    components.push({
      id: `CMP-${kind}-${slug(name)}`,
      kind,
      name,
      screenIds,
      purpose,
    });
  };

  add(
    "navigation",
    "Primary Navigation",
    screens.filter((s) => s.requiresAuth).map((s) => s.id),
    "Architectural navigation chrome",
  );
  add(
    "table",
    "Data Table",
    screens.filter((s) => s.kind === "list").map((s) => s.id),
    "Tabular list presentation",
  );
  add(
    "card",
    "Summary Card",
    screens.filter((s) => s.kind === "dashboard" || s.kind === "detail").map((s) => s.id),
    "Card summary surfaces",
  );
  add(
    "form",
    "Input Form",
    screens.filter((s) => s.kind === "form" || s.kind === "auth" || s.kind === "wizard").map((s) => s.id),
    "Form interaction surfaces",
  );
  add(
    "chart",
    "Analytics Chart",
    screens.filter((s) => s.kind === "analytics" || s.kind === "dashboard").map((s) => s.id),
    "Chart visualization slots",
  );
  add(
    "dialog",
    "Confirm Dialog",
    screens.filter((s) => s.layout === "modal" || s.kind === "form").map((s) => s.id),
    "Dialog confirmation surfaces",
  );
  add(
    "list",
    "Item List",
    screens.filter((s) => s.kind === "list" || s.kind === "notifications").map((s) => s.id),
    "List presentation",
  );
  add(
    "search",
    "Search Field",
    screens.filter((s) => s.kind === "list" || s.sourceQueryIds.length > 0).map((s) => s.id),
    "Search affordance",
  );
  add(
    "filter",
    "Filter Bar",
    screens.filter((s) => s.kind === "list" || s.kind === "analytics").map((s) => s.id),
    "Filter controls",
  );
  add(
    "widget",
    "Dashboard Widget",
    screens.filter((s) => s.kind === "dashboard").map((s) => s.id),
    "Dashboard widget slots",
  );
  add(
    "timeline",
    "Activity Timeline",
    screens.filter((s) => s.kind === "detail" || s.kind === "notifications").map((s) => s.id),
    "Timeline presentation",
  );

  return components;
}

function buildNavigation(screens: FrontendScreenSpec[]): NavigationSpec {
  const authScreens = screens.filter((s) => s.requiresAuth);
  const publicScreens = screens.filter((s) => !s.requiresAuth);

  const tree = [
    ...publicScreens.map((s) => ({
      id: `NAV-${s.id}`,
      label: s.name,
      screenId: s.id,
      children: [] as string[],
      protected: false,
    })),
    ...authScreens.map((s) => ({
      id: `NAV-${s.id}`,
      label: s.name,
      screenId: s.id,
      children: [] as string[],
      protected: true,
    })),
  ];

  const sidebar = authScreens
    .filter((s) => ["dashboard", "list", "admin", "settings", "analytics", "notifications"].includes(s.kind))
    .map((s) => s.id);
  const topNavigation = authScreens
    .filter((s) => ["dashboard", "settings", "notifications"].includes(s.kind))
    .map((s) => s.id);

  return {
    tree,
    sidebar,
    topNavigation,
    breadcrumbs: authScreens.map((s) => ({
      screenId: s.id,
      trail: [s.layout, s.name],
    })),
    deepLinks: screens.map((s) => ({
      screenId: s.id,
      pathHint: `/${slug(s.name)}`,
    })),
    protectedRoutes: authScreens.map((s) => s.id),
  };
}

function buildFlows(screens: FrontendScreenSpec[]): UserFlowSpec[] {
  const byKind = (kind: ScreenKind) => screens.filter((s) => s.kind === kind);
  const flows: UserFlowSpec[] = [];

  const link = (ids: string[]) =>
    ids.length
      ? ids.map((id, i) => (i < ids.length - 1 ? `  ${safe(id)} --> ${safe(ids[i + 1]!)}` : "")).filter(Boolean)
      : ["  Start --> End"];

  const auth = byKind("auth");
  if (auth.length) {
    flows.push({
      id: "FLOW-auth",
      name: "Authentication Flow",
      screenIds: auth.map((s) => s.id),
      mermaid: ["flowchart LR", ...auth.map((s) => `  ${safe(s.id)}["${escape(s.name)}"]`), ...link(auth.map((s) => s.id))].join("\n"),
    });
  }

  const dash = byKind("dashboard");
  if (dash.length) {
    flows.push({
      id: "FLOW-dashboard",
      name: "Dashboard Flow",
      screenIds: dash.map((s) => s.id),
      mermaid: ["flowchart LR", ...dash.map((s) => `  ${safe(s.id)}["${escape(s.name)}"]`), ...link(dash.map((s) => s.id))].join("\n"),
    });
  }

  const crud = [...byKind("list"), ...byKind("detail"), ...byKind("form")];
  if (crud.length) {
    flows.push({
      id: "FLOW-crud",
      name: "CRUD Flow",
      screenIds: crud.map((s) => s.id),
      mermaid: ["flowchart LR", ...crud.map((s) => `  ${safe(s.id)}["${escape(s.name)}"]`), ...link(crud.map((s) => s.id))].join("\n"),
    });
  }

  const notif = byKind("notifications");
  if (notif.length) {
    flows.push({
      id: "FLOW-notifications",
      name: "Notification Flow",
      screenIds: notif.map((s) => s.id),
      mermaid: ["flowchart LR", ...notif.map((s) => `  ${safe(s.id)}["${escape(s.name)}"]`), ...link(notif.map((s) => s.id))].join("\n"),
    });
  }

  const settings = byKind("settings");
  if (settings.length) {
    flows.push({
      id: "FLOW-settings",
      name: "Settings Flow",
      screenIds: settings.map((s) => s.id),
      mermaid: ["flowchart LR", ...settings.map((s) => `  ${safe(s.id)}["${escape(s.name)}"]`), ...link(settings.map((s) => s.id))].join("\n"),
    });
  }

  flows.push({
    id: "FLOW-navigation",
    name: "Navigation Flow",
    screenIds: screens.map((s) => s.id),
    mermaid: [
      "flowchart TB",
      "  Entry[Entry]",
      ...screens.slice(0, 12).map((s) => `  Entry --> ${safe(s.id)}["${escape(s.name)}"]`),
    ].join("\n"),
  });

  return flows;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "screen";
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
