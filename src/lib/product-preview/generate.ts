import type { BlueprintPayload } from "@/lib/brain/types";
import {
  synthesizeProductApp,
  type SynthesisHints,
} from "@/lib/product-synthesis/synthesize";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import {
  buildComponentRegistry,
  emptyCollaboration,
  generateAiSuggestions,
  mergeRegistryPreserve,
} from "./collaboration";
import {
  DESIGN_SCORE_THRESHOLD,
  type DesignScore,
  type PreviewBrand,
  type PreviewNavItem,
  type PreviewScreen,
  type PreviewSection,
  type PreviewThemeMode,
  type ProductPreviewPayload,
} from "./types";

export type PreviewProjectHints = SynthesisHints;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "screen";
}

function hashHue(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h % 360;
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${h} ${s}% ${l}%)`;
}

export function deriveBrand(
  blueprint: BlueprintPayload,
  hints?: PreviewProjectHints,
  overrides?: Partial<PreviewBrand> & { theme?: PreviewThemeMode },
): PreviewBrand {
  const name = blueprint.startupName || "Product";
  const industry =
    blueprint.business?.businessModel?.split(/[.!]/)[0]?.trim() ||
    "Software";
  const hue = hashHue(name + (blueprint.business?.problem ?? hints?.problem ?? ""));
  const theme = overrides?.theme ?? "dark";
  const dark = theme === "dark";

  return {
    name,
    tagline:
      blueprint.business?.solution?.split(/[.!]/)[0]?.trim() ||
      hints?.ideaDescription?.slice(0, 90) ||
      "Built for the way your customers work",
    industry,
    primary: overrides?.primary ?? hsl(hue, 72, dark ? 62 : 48),
    accent: overrides?.accent ?? hsl((hue + 40) % 360, 70, dark ? 58 : 46),
    background: overrides?.background ?? (dark ? "#07080c" : "#f7f8fb"),
    surface: overrides?.surface ?? (dark ? "#0e1118" : "#ffffff"),
    elevated: overrides?.elevated ?? (dark ? "#141824" : "#eef1f7"),
    text: overrides?.text ?? (dark ? "#f4f4f5" : "#111827"),
    muted: overrides?.muted ?? (dark ? "#9b98a8" : "#6b7280"),
    border: overrides?.border ?? (dark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)"),
    fontDisplay: overrides?.fontDisplay ?? "\"Söhne\", \"Segoe UI\", sans-serif",
    fontBody: overrides?.fontBody ?? "\"Inter Variable\", \"Segoe UI\", sans-serif",
    mood: overrides?.mood ?? "premium minimal",
    radius: overrides?.radius ?? "soft",
  };
}

function chartFromRoadmap(blueprint: BlueprintPayload): Array<{ label: string; value: number }> {
  const phases = blueprint.roadmap?.phases?.slice(0, 6) ?? [];
  if (phases.length) {
    return phases.map((p, i) => ({
      label: p.name.slice(0, 12),
      value: 40 + ((i * 17) % 55),
    }));
  }
  return [
    { label: "Week 1", value: 28 },
    { label: "Week 2", value: 46 },
    { label: "Week 3", value: 62 },
    { label: "Week 4", value: 78 },
  ];
}

function landingScreen(
  blueprint: BlueprintPayload,
  brand: PreviewBrand,
  hints?: PreviewProjectHints,
): PreviewScreen {
  const customers = blueprint.business?.targetCustomers?.slice(0, 4) ?? [
    hints?.customers || "Your customers",
  ];
  const features =
    blueprint.product?.uxRecommendations?.slice(0, 4) ??
    blueprint.business?.recommendations?.slice(0, 4) ??
    [
      "Clear navigation for every workflow",
      "Realtime visibility into progress",
      "Secure access for your team",
      "Designed for mobile and desktop",
    ];

  return {
    id: "landing",
    slug: "landing",
    name: "Landing",
    kind: "landing",
    purpose: `Public face of ${brand.name}`,
    primaryActions: ["Start free", "See product"],
    sections: [
      {
        id: "hero",
        kind: "hero",
        title: brand.name,
        body: `${brand.tagline}. Built for ${customers[0]}.`,
        actions: [
          { id: "cta-start", label: "Start now", style: "primary" },
          { id: "cta-demo", label: "Explore product", style: "ghost" },
        ],
      },
      {
        id: "features",
        kind: "features",
        title: "Why teams choose it",
        items: features.map((f, i) => ({
          id: `f-${i}`,
          label: f,
          detail: blueprint.business?.problem
            ? `Addresses: ${blueprint.business.problem.slice(0, 80)}`
            : hints?.problem
              ? `Addresses: ${hints.problem.slice(0, 80)}`
              : undefined,
        })),
      },
      {
        id: "audience",
        kind: "list",
        title: "Built for",
        items: customers.map((c, i) => ({
          id: `c-${i}`,
          label: c,
          detail: "Primary audience",
        })),
      },
      {
        id: "cta-bottom",
        kind: "cta",
        title: `Ready to run ${brand.name}?`,
        body: blueprint.business?.solution?.slice(0, 140) || brand.tagline,
        actions: [{ id: "cta-final", label: "Open workspace", style: "primary" }],
      },
    ],
  };
}

function dashboardScreen(blueprint: BlueprintPayload): PreviewScreen {
  const pages = blueprint.product?.applicationPages ?? [];
  const actions = pages.flatMap((p) => p.primaryActions).slice(0, 5);
  return {
    id: "dashboard",
    slug: "dashboard",
    name: "Dashboard",
    kind: "dashboard",
    purpose: "Operational home",
    primaryActions: actions.length ? actions : ["Review activity", "Create item"],
    sections: [
      {
        id: "stats",
        kind: "stats",
        title: "Today",
        items: [
          {
            id: "s1",
            label: "Active workflows",
            value: String(Math.max(3, pages.length)),
            tone: "live",
          },
          {
            id: "s2",
            label: "Open tasks",
            value: String(Math.max(2, actions.length)),
            tone: "neutral",
          },
          {
            id: "s3",
            label: "Health",
            value: "Stable",
            tone: "ok",
          },
        ],
      },
      {
        id: "chart",
        kind: "chart",
        title: "Progress trajectory",
        body: "Derived from your roadmap phases — preview signal only.",
        chart: chartFromRoadmap(blueprint),
      },
      {
        id: "queue",
        kind: "table",
        title: "Priority queue",
        items: (pages.length
          ? pages
          : [{ name: "Onboarding", purpose: "Get users productive", primaryActions: ["Invite"] }]
        )
          .slice(0, 5)
          .map((p, i) => ({
            id: `row-${i}`,
            label: p.name,
            detail: p.purpose,
            value: p.primaryActions[0] ?? "Open",
            tone: i === 0 ? "live" : "neutral",
          })),
      },
      {
        id: "empty-hint",
        kind: "empty",
        title: "Nothing blocked",
        body: "When work stalls, blockers appear here with a clear next action.",
        actions: [{ id: "new", label: "Create workflow", style: "primary" }],
      },
    ],
  };
}

function pageToScreen(
  page: { name: string; purpose: string; primaryActions: string[] },
  index: number,
  blueprint: BlueprintPayload,
): PreviewScreen {
  const id = `page-${slugify(page.name)}-${index}`;
  const fields = page.primaryActions.slice(0, 4).map((a, i) => ({
    id: `field-${i}`,
    label: a,
    placeholder: `Enter ${a.toLowerCase()}…`,
    type: (i % 3 === 1 ? "select" : "text") as "text" | "select",
    options: i % 3 === 1 ? ["Draft", "Active", "Done"] : undefined,
  }));

  return {
    id,
    slug: slugify(page.name),
    name: page.name,
    kind: /admin/i.test(page.name)
      ? "admin"
      : /setting/i.test(page.name)
        ? "settings"
        : /price|billing|plan/i.test(page.name)
          ? "pricing"
          : "workspace",
    purpose: page.purpose,
    primaryActions: page.primaryActions,
    sections: [
      {
        id: `${id}-hero`,
        kind: "tabs",
        title: page.name,
        body: page.purpose,
        items: [
          { id: "tab-overview", label: "Overview", tone: "live" },
          { id: "tab-activity", label: "Activity" },
          { id: "tab-insights", label: "Insights" },
        ],
        actions: page.primaryActions.slice(0, 2).map((a, i) => ({
          id: `act-${i}`,
          label: a,
          style: i === 0 ? "primary" : "ghost",
        })),
      },
      {
        id: `${id}-list`,
        kind: "list",
        title: "Key flows",
        items: page.primaryActions.map((a, i) => ({
          id: `flow-${i}`,
          label: a,
          detail: `Part of ${page.name}`,
        })),
      },
      {
        id: `${id}-form`,
        kind: "form",
        title: `Update ${page.name}`,
        fields: fields.length
          ? fields
          : [
              {
                id: "name",
                label: "Name",
                placeholder: "Name",
                type: "text",
              },
            ],
        actions: [
          { id: "save", label: "Save changes", style: "primary" },
          { id: "cancel", label: "Discard", style: "ghost" },
        ],
      },
      {
        id: `${id}-dialog`,
        kind: "dialog_demo",
        title: "Confirm action",
        body: `${page.primaryActions[0] ?? "Continue"} for ${blueprint.startupName}?`,
        actions: [
          { id: "confirm", label: "Confirm", style: "primary" },
          { id: "close", label: "Cancel", style: "ghost" },
        ],
      },
    ],
  };
}

function settingsScreen(blueprint: BlueprintPayload): PreviewScreen {
  return {
    id: "settings",
    slug: "settings",
    name: "Settings",
    kind: "settings",
    purpose: "Account and workspace preferences",
    primaryActions: ["Save profile", "Change theme"],
    sections: [
      {
        id: "profile",
        kind: "settings_group",
        title: "Workspace",
        fields: [
          {
            id: "org",
            label: "Organization",
            placeholder: blueprint.startupName,
            type: "text",
          },
          {
            id: "email",
            label: "Owner email",
            placeholder: "you@company.com",
            type: "email",
          },
          {
            id: "theme",
            label: "Theme",
            placeholder: "Theme",
            type: "select",
            options: ["Dark", "Light", "System"],
          },
          {
            id: "notify",
            label: "Product alerts",
            placeholder: "",
            type: "toggle",
          },
        ],
        actions: [{ id: "save-settings", label: "Save", style: "primary" }],
      },
    ],
  };
}

function adminScreen(blueprint: BlueprintPayload): PreviewScreen {
  return {
    id: "admin",
    slug: "admin",
    name: "Admin",
    kind: "admin",
    purpose: "Team and access control",
    primaryActions: ["Invite member", "Manage roles"],
    sections: [
      {
        id: "members",
        kind: "table",
        title: "Team",
        items: [
          {
            id: "m1",
            label: "Owner",
            detail: blueprint.startupName,
            value: "Admin",
            tone: "ok",
          },
          {
            id: "m2",
            label: "Operator",
            detail: "Pending invite",
            value: "Member",
            tone: "warn",
          },
        ],
        actions: [{ id: "invite", label: "Invite member", style: "primary" }],
      },
      {
        id: "roles",
        kind: "list",
        title: "Roles",
        items: [
          { id: "r1", label: "Admin", detail: "Full access" },
          { id: "r2", label: "Member", detail: "Day-to-day workflows" },
          { id: "r3", label: "Viewer", detail: "Read-only" },
        ],
      },
    ],
  };
}

function pricingScreen(blueprint: BlueprintPayload): PreviewScreen {
  const price = blueprint.pricing;
  const base = price?.estimatedFixedPrice ?? 0;
  return {
    id: "pricing",
    slug: "pricing",
    name: "Pricing",
    kind: "pricing",
    purpose: "Plans aligned to delivery",
    primaryActions: ["Choose plan"],
    sections: [
      {
        id: "plans",
        kind: "pricing",
        title: "Plans",
        items: [
          {
            id: "starter",
            label: "Starter",
            detail: "Core product for early teams",
            value: base ? `${Math.round(base * 0.4)}` : "Launch",
          },
          {
            id: "growth",
            label: "Growth",
            detail: "Full workspace + admin",
            value: base ? `${Math.round(base * 0.7)}` : "Scale",
            tone: "live",
          },
          {
            id: "scale",
            label: "Scale",
            detail:
              price?.priceBreakdown?.[0]?.item ||
              "Production-ready delivery",
            value: base ? `${Math.round(base)}` : "Enterprise",
          },
        ],
        actions: [{ id: "pick", label: "Select Growth", style: "primary" }],
      },
    ],
  };
}

function mobileScreen(blueprint: BlueprintPayload, brand: PreviewBrand): PreviewScreen {
  const first = blueprint.product?.applicationPages?.[0];
  return {
    id: "mobile",
    slug: "mobile",
    name: "Mobile",
    kind: "mobile",
    purpose: "Phone-first experience",
    primaryActions: first?.primaryActions?.slice(0, 2) ?? ["Open", "Notify"],
    sections: [
      {
        id: "mobile-hero",
        kind: "hero",
        title: brand.name,
        body: first?.purpose || brand.tagline,
        actions: [
          {
            id: "m-primary",
            label: first?.primaryActions?.[0] ?? "Continue",
            style: "primary",
          },
        ],
      },
      {
        id: "mobile-list",
        kind: "list",
        title: "Quick actions",
        items: (first?.primaryActions ?? ["Inbox", "Search", "Profile"]).map(
          (a, i) => ({
            id: `ma-${i}`,
            label: a,
            detail: "Mobile shortcut",
          }),
        ),
      },
    ],
  };
}

export function buildNavigation(screens: PreviewScreen[]): PreviewNavItem[] {
  const iconFor = (kind: PreviewScreen["kind"]): PreviewNavItem["icon"] => {
    if (kind === "landing") return "home";
    if (kind === "dashboard") return "grid";
    if (kind === "admin") return "shield";
    if (kind === "settings") return "settings";
    if (kind === "pricing") return "chart";
    if (kind === "mobile") return "spark";
    return "users";
  };
  return screens
    .filter((s) => s.kind !== "auth")
    .map((s) => ({
      id: `nav-${s.id}`,
      label: s.name,
      screenId: s.id,
      icon: iconFor(s.kind),
    }));
}

export function computeDesignScore(input: {
  brand: PreviewBrand;
  screens: PreviewScreen[];
  theme: PreviewThemeMode;
  navigation: PreviewNavItem[];
  app?: ProductAppSpec | null;
}): DesignScore {
  if (input.app) {
    const s = input.app.score;
    return {
      ux: s.ux,
      ui: s.visualQuality,
      accessibility: s.accessibility,
      responsiveness: s.responsiveness,
      performance: s.performance,
      businessFit: s.businessFit,
      consistency: s.consistency,
      visualQuality: s.visualQuality,
      modernity: s.modernity,
      interaction: s.interaction,
      professionalLevel: s.professionalLevel,
      overall: s.overall,
      threshold: s.threshold,
      passes: s.passes,
      notes: s.notes,
    };
  }

  const notes: string[] = [];
  const hasLanding = input.screens.some((s) => s.kind === "landing");
  const hasDashboard = input.screens.some((s) => s.kind === "dashboard");
  const hasSettings = input.screens.some((s) => s.kind === "settings");
  const sectionCount = input.screens.reduce((n, s) => n + s.sections.length, 0);
  const hasEmpty = input.screens.some((s) =>
    s.sections.some((sec) => sec.kind === "empty"),
  );
  const hasForm = input.screens.some((s) =>
    s.sections.some((sec) => sec.kind === "form"),
  );
  const hasDialog = input.screens.some((s) =>
    s.sections.some((sec) => sec.kind === "dialog_demo"),
  );
  const copyOk = input.screens.every((s) =>
    s.sections.every(
      (sec) =>
        !/lorem|ipsum|placeholder text|sample text/i.test(
          `${sec.title} ${sec.body ?? ""}`,
        ),
    ),
  );

  let ux = 55;
  if (hasLanding) ux += 8;
  if (hasDashboard) ux += 8;
  if (hasSettings) ux += 5;
  if (hasEmpty) ux += 6;
  if (hasForm) ux += 6;
  if (hasDialog) ux += 4;
  if (input.navigation.length >= 4) ux += 5;
  else notes.push("Add clearer navigation coverage");

  let ui = 60;
  if (input.brand.primary && input.brand.accent) ui += 10;
  if (input.brand.mood.includes("premium") || input.brand.mood.includes("minimal"))
    ui += 8;
  if (input.theme === "dark" || input.theme === "light") ui += 6;
  if (sectionCount >= 12) ui += 8;
  else notes.push("Expand screen density for a finished product feel");

  let accessibility = 62;
  if (copyOk) accessibility += 10;
  if (hasForm) accessibility += 8;
  if (input.brand.muted && input.brand.text) accessibility += 8;
  else notes.push("Ensure text/muted contrast tokens");

  let responsiveness = 65;
  if (input.screens.some((s) => s.kind === "mobile")) responsiveness += 15;
  else notes.push("Include a mobile screen");
  if (input.screens.length >= 5) responsiveness += 10;

  let performance = 78;
  if (input.screens.length <= 12) performance += 8;
  else performance -= 5;

  let businessFit = 58;
  if (input.brand.tagline.length > 12) businessFit += 10;
  if (hasLanding && hasDashboard) businessFit += 12;
  if (input.screens.some((s) => s.kind === "pricing" || s.kind === "admin"))
    businessFit += 10;

  let consistency = 60;
  if (input.navigation.every((n) => input.screens.some((s) => s.id === n.screenId)))
    consistency += 15;
  if (input.screens.every((s) => s.sections.length >= 2)) consistency += 12;
  else notes.push("Every screen needs at least two sections");

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const scores = {
    ux: clamp(ux),
    ui: clamp(ui),
    accessibility: clamp(accessibility),
    responsiveness: clamp(responsiveness),
    performance: clamp(performance),
    businessFit: clamp(businessFit),
    consistency: clamp(consistency),
  };
  const overall = clamp(
    scores.ux * 0.18 +
      scores.ui * 0.18 +
      scores.accessibility * 0.12 +
      scores.responsiveness * 0.12 +
      scores.performance * 0.1 +
      scores.businessFit * 0.18 +
      scores.consistency * 0.12,
  );

  notes.push("Legacy screen score — synthesize Product App for Phase 04 gate");

  return {
    ...scores,
    overall,
    threshold: DESIGN_SCORE_THRESHOLD,
    passes: overall >= DESIGN_SCORE_THRESHOLD,
    notes,
  };
}

export function generateProductPreview(input: {
  id: string;
  projectId: string;
  version: number;
  blueprint: BlueprintPayload;
  hints?: PreviewProjectHints;
  previous?: ProductPreviewPayload | null;
  theme?: PreviewThemeMode;
  brandOverrides?: Partial<PreviewBrand>;
}): ProductPreviewPayload {
  const now = new Date().toISOString();
  const theme = input.theme ?? input.previous?.theme ?? "dark";
  const brand = deriveBrand(input.blueprint, input.hints, {
    ...input.previous?.brand,
    ...input.brandOverrides,
    theme,
  });

  const pages = input.blueprint.product?.applicationPages ?? [];
  const screens: PreviewScreen[] = [
    landingScreen(input.blueprint, brand, input.hints),
    dashboardScreen(input.blueprint),
    ...pages.slice(0, 6).map((p, i) => pageToScreen(p, i, input.blueprint)),
    settingsScreen(input.blueprint),
  ];

  if (input.hints?.needsAdmin !== false) {
    screens.push(adminScreen(input.blueprint));
  }
  screens.push(pricingScreen(input.blueprint));
  screens.push(mobileScreen(input.blueprint, brand));

  // Dedupe by slug keeping first
  const seen = new Set<string>();
  const unique = ensureSectionQuality(
    screens.filter((s) => {
      if (seen.has(s.slug)) return false;
      seen.add(s.slug);
      return true;
    }),
  );

  const navigation = buildNavigation(unique);
  const app = synthesizeProductApp({
    blueprint: input.blueprint,
    brand,
    theme,
    hints: input.hints,
    previous: input.previous?.app ?? null,
  });
  const designScore = computeDesignScore({
    brand,
    screens: unique,
    theme,
    navigation,
    app,
  });

  const registry = mergeRegistryPreserve(
    input.previous?.collaboration?.registry ?? [],
    buildComponentRegistry(app),
  );
  const baseCollab =
    input.previous?.collaboration ?? emptyCollaboration();
  const collaboration = {
    ...baseCollab,
    registry,
    suggestions:
      baseCollab.suggestions.length > 0
        ? baseCollab.suggestions
        : generateAiSuggestions({ app, registry }),
  };

  return {
    id: input.id,
    projectId: input.projectId,
    startupName: input.blueprint.startupName,
    version: input.version,
    status: "ready",
    theme,
    brand,
    navigation,
    screens: unique,
    app,
    designScore,
    customerProblem:
      input.blueprint.business?.problem ||
      input.hints?.problem ||
      "Customer problem not captured",
    customerAudience:
      input.blueprint.business?.targetCustomers?.[0] ||
      input.hints?.customers ||
      "Target users",
    businessGoals: [
      input.blueprint.business?.solution?.slice(0, 120) || brand.tagline,
      ...(input.blueprint.business?.recommendations?.slice(0, 2) ?? []),
    ].filter(Boolean),
    history: [
      ...(input.previous?.history ?? []),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "product_synthesis",
        note: `Product synthesis v${input.version} · score ${designScore.overall}`,
        createdAt: now,
      },
    ],
    improvements: input.previous?.improvements ?? [],
    createdAt: input.previous?.createdAt ?? now,
    updatedAt: now,
    approvedAt: null,
    immutable: false,
    collaboration,
  };
}

export function applyImprovementHeuristics(
  preview: ProductPreviewPayload,
  instruction: string,
): {
  theme?: PreviewThemeMode;
  brandOverrides: Partial<PreviewBrand>;
  summary: string;
} {
  const text = instruction.toLowerCase();
  const brandOverrides: Partial<PreviewBrand> = {};
  let theme: PreviewThemeMode | undefined;
  const notes: string[] = [];

  if (/blue/.test(text)) {
    brandOverrides.primary = "hsl(217 91% 60%)";
    brandOverrides.accent = "hsl(199 89% 48%)";
    notes.push("shifted palette to blue");
  } else if (/green|emerald/.test(text)) {
    brandOverrides.primary = "hsl(160 84% 39%)";
    brandOverrides.accent = "hsl(152 76% 46%)";
    notes.push("shifted palette to green");
  } else if (/orange|amber/.test(text)) {
    brandOverrides.primary = "hsl(24 95% 53%)";
    brandOverrides.accent = "hsl(38 92% 50%)";
    notes.push("shifted palette to warm amber");
  } else if (/purple|violet/.test(text) === false && /no purple|less purple/.test(text)) {
    brandOverrides.primary = "hsl(210 40% 55%)";
    brandOverrides.accent = "hsl(199 80% 50%)";
    notes.push("removed purple bias");
  }

  if (/light mode|lighter|bright/.test(text)) {
    theme = "light";
    notes.push("switched to light theme");
  } else if (/dark mode|darker/.test(text)) {
    theme = "dark";
    notes.push("switched to dark theme");
  }

  if (/minimal|cleaner|simple/.test(text)) {
    brandOverrides.mood = "premium minimal";
    brandOverrides.radius = "sharp";
    notes.push("tightened minimal language");
  }
  if (/glass|glassmorphism/.test(text)) {
    brandOverrides.mood = "glass premium";
    brandOverrides.radius = "soft";
    notes.push("applied glass atmosphere");
  }
  if (/premium|luxury|refined/.test(text)) {
    brandOverrides.mood = "premium refined";
    notes.push("raised premium treatment");
  }
  if (/sidebar|left nav/.test(text)) {
    notes.push("emphasized sidebar navigation");
  }
  if (/pricing|price/.test(text)) {
    notes.push("ensured pricing surface remains prominent");
  }
  if (/landing/.test(text)) {
    notes.push("rebuilt landing emphasis");
  }

  if (!notes.length) {
    notes.push("applied general polish pass");
    brandOverrides.mood = `${preview.brand.mood} · refined`;
  }

  return {
    theme,
    brandOverrides,
    summary: notes.join("; "),
  };
}

export function ensureSectionQuality(screens: PreviewScreen[]): PreviewScreen[] {
  return screens.map((screen) => {
    const sections: PreviewSection[] = screen.sections.map((sec) => ({
      ...sec,
      title: sec.title.replace(/lorem ipsum/gi, "").trim() || screen.name,
      body: sec.body?.replace(/lorem ipsum/gi, "").trim(),
    }));
    if (sections.length < 2) {
      sections.push({
        id: `${screen.id}-empty`,
        kind: "empty",
        title: "Ready when you are",
        body: `Continue the ${screen.name} flow when you have something new.`,
        actions: [
          {
            id: `${screen.id}-go`,
            label: screen.primaryActions[0] ?? "Continue",
            style: "primary",
          },
        ],
      });
    }
    return { ...screen, sections };
  });
}
