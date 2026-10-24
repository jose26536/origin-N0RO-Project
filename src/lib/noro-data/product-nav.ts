/** Shared product navigation identity for marketing + workspace shells. */

export type ProductNavKey =
  | "verify"
  | "api"
  | "intelligence"
  | "leads"
  | "commerce"
  | "marketplace"
  | "docs";

export const PRODUCT_NAV = [
  { key: "commerce" as const, label: "Commerce", href: "/commerce", accent: "#A890FF", subtitle: "Ecommerce Monitoring" },
  {
    key: "verify" as const,
    label: "Verify",
    href: "/verify",
    accent: "#00C853",
    subtitle: "Company Identity Verification",
  },
  {
    key: "api" as const,
    label: "API",
    href: "/data/api",
    accent: "#2E7FFF",
    subtitle: "Developer Intelligence API",
  },
  {
    key: "intelligence" as const,
    label: "Intelligence",
    href: "/data/intelligence",
    accent: "#7C5CFF",
    subtitle: "AI Research Command",
  },
  {
    key: "leads" as const,
    label: "Leads",
    href: "/data/leads",
    accent: "#00D9FF",
    subtitle: "Qualified B2B Prospects",
  },
  {
    key: "marketplace" as const,
    label: "Marketplace",
    href: "/data/marketplace",
    accent: "#F0ABFC",
    subtitle: "Data Marketplace · Trust Scanner",
  },
  {
    key: "docs" as const,
    label: "Docs",
    href: "/data/docs",
    accent: "#C0C4D4",
    subtitle: "Platform Documentation",
  },
] as const;

export function productNavAccent(key: string): string {
  return PRODUCT_NAV.find((p) => p.key === key || p.label === key)?.accent ?? "#7C5CFF";
}
