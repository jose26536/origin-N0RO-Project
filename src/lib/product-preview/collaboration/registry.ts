import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { ComponentRegistryItem } from "./types";

/** Build selectable component registry from synthesized product app. */
export function buildComponentRegistry(
  app: ProductAppSpec,
): ComponentRegistryItem[] {
  const items: ComponentRegistryItem[] = [];

  items.push({
    id: "shell.sidebar",
    name: "Sidebar",
    kind: "sidebar",
    purpose: "Primary application navigation",
    routePath: "/app",
    ownerModule: "Shell",
    dependencies: ["Header", "Routes"],
    filePath: "src/components/Sidebar.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "shell.navbar",
    name: "Top Navigation",
    kind: "navbar",
    purpose: "Horizontal navigation & workspace chrome",
    routePath: "/app",
    ownerModule: "Shell",
    dependencies: ["Header"],
    filePath: "src/components/Header.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "shell.header",
    name: "Header",
    kind: "section",
    purpose: "Search, theme, profile, notifications",
    routePath: "/app",
    ownerModule: "Shell",
    dependencies: ["NotificationCenter"],
    filePath: "src/components/Header.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "landing.hero",
    name: "Landing Hero",
    kind: "hero",
    purpose: "Brand introduction and primary CTA",
    routePath: "/",
    ownerModule: "Landing",
    dependencies: ["Landing CTAs"],
    filePath: "src/app/Landing.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "landing.cta",
    name: "Landing CTA",
    kind: "button",
    purpose: "Primary conversion action on landing",
    routePath: "/",
    ownerModule: "Landing",
    dependencies: ["Hero"],
    filePath: "src/app/Landing.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "dashboard.stats",
    name: "Dashboard Cards",
    kind: "card",
    purpose: "KPI summary cards",
    routePath: "/app",
    ownerModule: "Dashboard",
    dependencies: ["Entity store"],
    filePath: "src/app/Dashboard.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "dashboard.chart",
    name: "Dashboard Chart",
    kind: "chart",
    purpose: "Activity visualization",
    routePath: "/app",
    ownerModule: "Dashboard",
    dependencies: ["Charts.tsx"],
    filePath: "src/components/Charts.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  for (const entity of app.entities) {
    items.push({
      id: `entity.${entity.id}.table`,
      name: `${entity.plural} Table`,
      kind: "table",
      purpose: `Browse and manage ${entity.plural.toLowerCase()}`,
      routePath: `/app/${entity.id}`,
      ownerModule: entity.plural,
      dependencies: ["Search", "Filters", "Dialog"],
      filePath: `src/app/${entity.id}/page.tsx`,
      locked: false,
      version: 1,
      workflow: "draft",
    });
    items.push({
      id: `entity.${entity.id}.create`,
      name: `Create ${entity.name}`,
      kind: "button",
      purpose: `Open create dialog for ${entity.name}`,
      routePath: `/app/${entity.id}`,
      ownerModule: entity.plural,
      dependencies: [`${entity.plural} Table`, "Dialog"],
      filePath: `src/app/${entity.id}/page.tsx`,
      locked: false,
      version: 1,
      workflow: "draft",
    });
    items.push({
      id: `entity.${entity.id}.form`,
      name: `${entity.name} Form`,
      kind: "form",
      purpose: `Create/edit ${entity.name} fields`,
      routePath: `/app/${entity.id}`,
      ownerModule: entity.plural,
      dependencies: ["Dialog"],
      filePath: `src/app/${entity.id}/page.tsx`,
      locked: false,
      version: 1,
      workflow: "draft",
    });
  }

  items.push({
    id: "billing.pricing",
    name: "Pricing Cards",
    kind: "pricing",
    purpose: "Plan selection and billing CTAs",
    routePath: "/app/billing",
    ownerModule: "Billing",
    dependencies: ["Billing.tsx"],
    filePath: "src/app/Billing.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "settings.panel",
    name: "Settings Panel",
    kind: "form",
    purpose: "Workspace preferences",
    routePath: "/app/settings",
    ownerModule: "Settings",
    dependencies: ["Theme"],
    filePath: "src/app/Settings.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "notifications.center",
    name: "Notification Center",
    kind: "widget",
    purpose: "Inbox and alerts",
    routePath: "/app/notifications",
    ownerModule: "Notifications",
    dependencies: ["Header"],
    filePath: "src/components/NotificationCenter.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "shell.dialog",
    name: "Modal Dialog",
    kind: "dialog",
    purpose: "Confirmations and entity editors",
    routePath: "/app",
    ownerModule: "Shell",
    dependencies: ["Forms"],
    filePath: null,
    locked: false,
    version: 1,
    workflow: "draft",
  });

  items.push({
    id: "landing.footer",
    name: "Landing Footer",
    kind: "footer",
    purpose: "Closing CTA and secondary links",
    routePath: "/",
    ownerModule: "Landing",
    dependencies: ["Landing"],
    filePath: "src/app/Landing.tsx",
    locked: false,
    version: 1,
    workflow: "draft",
  });

  return items;
}

export function mergeRegistryPreserve(
  previous: ComponentRegistryItem[],
  next: ComponentRegistryItem[],
): ComponentRegistryItem[] {
  const prevMap = new Map(previous.map((p) => [p.id, p]));
  return next.map((item) => {
    const old = prevMap.get(item.id);
    if (!old) return item;
    return {
      ...item,
      version: old.version,
      locked: old.locked,
      workflow: old.workflow === "frozen" ? "frozen" : old.workflow,
    };
  });
}
