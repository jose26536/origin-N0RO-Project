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
    shortName: "API",
    title: "Developer Intelligence API",
    subtitle: "Production endpoints. One key. Full provenance on every response.",
    accent: "#2E7FFF",
    name: "NORO API",
    audience: "Developers, AI agents, applications",
    value: "Verified company data through one API, with evidence, provenance and confidence.",
    href: "/data/api",
    homePrompt: "Generate the API request for this dataset.",
    nav: [
      { href: "/data/api", label: "Quickstart", tab: "overview" },
      { href: "/data/api?tab=playground", label: "Playground", tab: "playground" },
      { href: "/data/api?tab=catalog", label: "Catalog", tab: "catalog" },
      { href: "/data/api?tab=keys", label: "API keys", tab: "keys" },
      { href: "/data/api?tab=usage", label: "Usage", tab: "usage" },
      { href: "/data/docs", label: "Docs" },
    ] satisfies ProductNavItem[],
  },
  leads: {
    id: "leads" as const,
    shortName: "Leads",
    title: "Qualified B2B Prospects",
    subtitle: "Evidence-backed matches. Qualification before outreach — never spam.",
    accent: "#00D9FF",
    name: "NORO Leads",
    audience: "Sales, growth, founders, agencies, recruiters",
    value: "Find companies that match your ICP and see exactly why they qualify.",
    href: "/data/leads",
    homePrompt: "Find 10 software companies in the United States.",
    nav: [
      { href: "/data/leads", label: "Discover", tab: "discover" },
      { href: "/data/leads/shopify", label: "Shopify storefronts" },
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
    shortName: "Intel",
    title: "AI Research Command",
    subtitle: "Ask the graph. Grounded answers with sources — never invented rows.",
    accent: "#7C5CFF",
    name: "NORO Intelligence",
    audience: "Founders, analysts, investors, strategy and research teams",
    value: "Ask a company question. Get the answer with the evidence attached.",
    href: "/data/intelligence",
    homePrompt: "What evidence do you have about Microsoft?",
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
  accent: "#C0C4D4",
  href: "/data/docs",
} as const;

export const SHARED_NAV: ProductNavItem[] = [
  { href: "/data/stores", label: "Stores" },
  { href: "/data/products", label: "Products" },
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
  if (pathname.startsWith("/data/intelligence") || pathname.startsWith("/data/stores") || pathname.startsWith("/data/products")) return "intelligence";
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
        : "company records";
  return `From the owned NORO graph, ${opts.matched.toLocaleString()} ${verb} match this request: ${shown.join(", ")}${extra}. Every card below is a stored canonical company.`;
}
