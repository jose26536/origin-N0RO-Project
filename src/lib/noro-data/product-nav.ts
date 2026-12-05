/**
 * Shared product navigation identity for marketing + workspace shells.
 * N0RO ships exactly four products: Leads, E-commerce, Verify and Intelligence.
 * API, Docs, Usage, Billing and Account are shared platform areas, not products.
 */

export type ProductNavKey = "leads" | "commerce" | "verify" | "intelligence";
export type PlatformNavKey = "api" | "docs" | "usage" | "billing" | "account";

export type ProductSubNavItem = { href: string; label: string; tab?: string };

export type ProductNavEntry = {
  key: ProductNavKey;
  label: string;
  href: string;
  accent: string;
  subtitle: string;
  description: string;
  sub: ProductSubNavItem[];
};

export const PRODUCT_NAV: readonly ProductNavEntry[] = [
  {
    key: "leads",
    label: "Leads",
    href: "/data/leads",
    accent: "#00D9FF",
    subtitle: "B2B prospecting",
    description: "Build an ICP, discover matching companies and see exactly why each one qualifies.",
    sub: [
      { href: "/data/leads", label: "Discover", tab: "discover" },
      { href: "/data/leads/shopify", label: "Shopify storefronts" },
      { href: "/data/leads?tab=companies", label: "Company profile", tab: "companies" },
      { href: "/data/leads?tab=lists", label: "Lists", tab: "lists" },
      { href: "/data/leads?tab=pipeline", label: "Pipeline", tab: "pipeline" },
      { href: "/data/sources", label: "Sources" },
    ],
  },
  {
    key: "commerce",
    label: "E-commerce",
    href: "/commerce",
    accent: "#C77DFF",
    subtitle: "Store & product intelligence",
    description: "Monitor public Shopify catalogs, track prices over time and act on evidence-backed signals.",
    sub: [
      { href: "/commerce", label: "Overview" },
      { href: "/commerce/stores", label: "Stores" },
      { href: "/commerce/products", label: "Products" },
      { href: "/commerce/signals", label: "Signals" },
    ],
  },
  {
    key: "verify",
    label: "Verify",
    href: "/verify",
    accent: "#2BD982",
    subtitle: "Company verification",
    description: "Check a legal entity against official registries with the source and status on every field.",
    sub: [
      { href: "/verify", label: "Verify a company" },
      { href: "/verify#method", label: "Method & statuses" },
      { href: "/verify#sources", label: "Registry sources" },
      { href: "/verify#pricing", label: "Plan" },
    ],
  },
  {
    key: "intelligence",
    label: "Intelligence",
    href: "/data/intelligence",
    accent: "#9A82FF",
    subtitle: "Signals & research",
    description: "Ask the evidence graph, follow company signals and changes, and keep every claim traceable.",
    sub: [
      { href: "/data/intelligence", label: "Research", tab: "research" },
      { href: "/data/intelligence?tab=companies", label: "Company profile", tab: "companies" },
      { href: "/data/intelligence?tab=signals", label: "Signals", tab: "signals" },
      { href: "/data/intelligence?tab=changes", label: "Changes", tab: "changes" },
      { href: "/data/intelligence?tab=trends", label: "Trends", tab: "trends" },
      { href: "/data/intelligence?tab=watchlists", label: "Watchlists", tab: "watchlists" },
      { href: "/data/sources", label: "Sources" },
    ],
  },
] as const;

export const PLATFORM_NAV: ReadonlyArray<{ key: PlatformNavKey; label: string; href: string }> = [
  { key: "api", label: "API", href: "/data/api" },
  { key: "docs", label: "Docs", href: "/data/docs" },
  { key: "usage", label: "Usage", href: "/data/api?tab=usage" },
  { key: "billing", label: "Billing", href: "/data/billing" },
  { key: "account", label: "Account", href: "/data/account" },
];

export function productNavAccent(key: string): string {
  return PRODUCT_NAV.find((p) => p.key === key || p.label === key)?.accent ?? "#7C5CFF";
}

export function productNavByKey(key: ProductNavKey): ProductNavEntry {
  return PRODUCT_NAV.find((p) => p.key === key)!;
}

/** Which of the four products a pathname belongs to (null for shared/platform areas). */
export function productKeyFromPath(pathname: string): ProductNavKey | null {
  if (pathname.startsWith("/data/leads")) return "leads";
  if (pathname.startsWith("/commerce")) return "commerce";
  if (pathname.startsWith("/verify")) return "verify";
  if (
    pathname.startsWith("/data/intelligence") ||
    pathname.startsWith("/data/companies") ||
    pathname.startsWith("/data/stores") ||
    pathname.startsWith("/data/products")
  ) {
    return "intelligence";
  }
  return null;
}

export function platformKeyFromPath(pathname: string, tab: string | null): PlatformNavKey | null {
  if (pathname.startsWith("/data/docs")) return "docs";
  if (pathname.startsWith("/data/billing")) return "billing";
  if (pathname.startsWith("/data/account")) return "account";
  if (pathname === "/api" || pathname.startsWith("/data/api") || pathname.startsWith("/data/playground")) {
    return tab === "usage" ? "usage" : "api";
  }
  return null;
}
