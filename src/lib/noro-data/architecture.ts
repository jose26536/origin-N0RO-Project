import type { NoroProductId } from "./types";

export const NORO_AI_NAME = "NORO AI";

export type ProductNavItem = {
  href: string;
  label: string;
  tab?: string;
};

export const PRODUCT_ROUTE_MAP = {
  api: {
    id: "api" as const,
    name: "API",
    shortName: "API",
    title: "Developer Intelligence API",
    subtitle: "Production endpoints. One key. Full provenance on every response.",
    audience: "Developers, AI agents, applications",
    value: "Ship verified company intelligence into your product in minutes.",
    href: "/data/api",
    homePrompt: "Generate the API request for OpenAI company profile with sources.",
    accent: "#2E7FFF",
    nav: [
      { href: "/data/api", label: "Overview", tab: "overview" },
      { href: "/data/api?tab=playground", label: "Playground", tab: "playground" },
      { href: "/data/api?tab=catalog", label: "Catalog", tab: "catalog" },
      { href: "/data/api?tab=keys", label: "Keys", tab: "keys" },
      { href: "/data/api?tab=usage", label: "Usage", tab: "usage" },
      { href: "/data/docs", label: "Docs" },
    ] satisfies ProductNavItem[],
  },
  leads: {
    id: "leads" as const,
    name: "Leads",
    shortName: "Leads",
    title: "Qualified B2B Prospects",
    subtitle: "Evidence-backed matches. Qualification before outreach — never spam.",
    audience: "Sales, growth, founders, agencies, recruiters",
    value: "Find companies you can defend, then move them into pipeline.",
    href: "/data/leads",
    homePrompt: "Find Series A SaaS companies in the US matching enterprise ICP.",
    accent: "#00D9FF",
    nav: [
      { href: "/data/leads", label: "Discover", tab: "discover" },
      { href: "/data/leads?tab=people", label: "People", tab: "people" },
      { href: "/data/leads?tab=companies", label: "Companies", tab: "companies" },
      { href: "/data/leads?tab=lists", label: "Lists", tab: "lists" },
      { href: "/data/leads?tab=campaigns", label: "Campaigns", tab: "campaigns" },
      { href: "/data/leads?tab=inbox", label: "Inbox", tab: "inbox" },
      { href: "/data/leads?tab=pipeline", label: "Pipeline", tab: "pipeline" },
      { href: "/data/sources", label: "Sources" },
    ] satisfies ProductNavItem[],
  },
  intelligence: {
    id: "intelligence" as const,
    name: "Intelligence",
    shortName: "Intel",
    title: "AI Research Command",
    subtitle: "Ask the graph. Grounded answers with sources — never invented rows.",
    audience: "Founders, analysts, investors, strategy and research teams",
    value: "Understand companies, markets, and change with inspectable evidence.",
    href: "/data/intelligence",
    homePrompt: "What is Apple's revenue model, with official sources?",
    accent: "#7C5CFF",
    nav: [
      { href: "/data/intelligence", label: "Research", tab: "research" },
      { href: "/data/intelligence?tab=companies", label: "Companies", tab: "companies" },
      { href: "/data/intelligence?tab=signals", label: "Signals", tab: "signals" },
      { href: "/data/intelligence?tab=changes", label: "Changes", tab: "changes" },
      { href: "/data/intelligence?tab=trends", label: "Trends", tab: "trends" },
      { href: "/data/intelligence?tab=watchlists", label: "Watchlists", tab: "watchlists" },
      { href: "/data/sources", label: "Sources" },
    ] satisfies ProductNavItem[],
  },
} as const;

export const VERIFY_PRODUCT = {
  id: "verify" as const,
  name: "Verify",
  shortName: "Verify",
  title: "Company Identity Verification",
  subtitle: "Official registries. Confidence you can inspect. Evidence on every field.",
  accent: "#00C853",
  href: "/verify",
} as const;

export const DOCS_PRODUCT = {
  id: "docs" as const,
  name: "Docs",
  shortName: "Docs",
  title: "Platform Documentation",
  subtitle: "Authentication, endpoints, credits, and provenance — written for production.",
  accent: "#2E7FFF",
  href: "/data/docs",
} as const;

export const SHARED_NAV: ProductNavItem[] = [
  { href: "/data/companies", label: "Companies" },
  { href: "/data/billing", label: "Billing" },
  { href: "/data/account", label: "Account" },
];

export const PUBLIC_ROUTES = {
  landing: "/",
  demo: "/demo",
  start: "/data",
  api: "/data/api",
  leads: "/data/leads",
  intelligence: "/data/intelligence",
  sources: "/data/sources",
  billing: "/data/billing",
} as const;

export function architectureProduct(id: NoroProductId) {
  return PRODUCT_ROUTE_MAP[id];
}

export function productFromWorkspacePath(pathname: string): NoroProductId | null {
  if (pathname.startsWith("/data/leads")) return "leads";
  if (pathname.startsWith("/data/intelligence")) return "intelligence";
  if (
    pathname.startsWith("/data/api") ||
    pathname.startsWith("/data/docs") ||
    pathname.startsWith("/data/playground")
  ) {
    return "api";
  }
  return null;
}

export const ASK_NORO_AS_PRODUCT = false;

export function groundedAiSummary(opts: {
  product: NoroProductId;
  query: string;
  matched: number;
  searched: number;
  names: string[];
  inventedRows: boolean;
}): string {
  if (opts.inventedRows) {
    return "NORO AI refused to answer because results would not be backed by stored evidence.";
  }
  if (opts.matched === 0) {
    return `No stored companies matched “${opts.query}” in the NORO graph (${opts.searched.toLocaleString()} canonical records searched). Empty means empty.`;
  }
  const shown = opts.names.slice(0, 5);
  const extra = opts.matched > shown.length ? ` and ${opts.matched - shown.length} more` : "";
  const verb =
    opts.product === "leads"
      ? "prospects"
      : opts.product === "api"
        ? "records you can request"
        : "companies with stored history";
  return `From the owned NORO graph, ${opts.matched.toLocaleString()} ${verb} match this request: ${shown.join(", ")}${extra}. Every card below is a stored canonical company.`;
}
