import Link from "next/link";
import { PRODUCT_NAV } from "@/lib/noro-data/product-nav";
import { N0roWordmark } from "./brand";

const COLUMNS = [
  { title: "Products", links: PRODUCT_NAV.map((p) => ({ href: p.href, label: p.label })) },
  {
    title: "Developers",
    links: [
      { href: "/data/api", label: "API" },
      { href: "/data/docs", label: "Documentation" },
      { href: "/data/docs/intelligence", label: "Intelligence API docs" },
      { href: "/data/sources", label: "Source registry" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/companies", label: "Company evidence examples" },
      { href: "/resources", label: "Founder resources" },
      { href: "/#evidence", label: "Evidence method" },
      { href: "/#pricing", label: "Pricing" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/data", label: "Sign in" },
      { href: "/data/billing", label: "Billing" },
      { href: "/data/account", label: "Account" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-[var(--line-1)] bg-[var(--ink-0)]">
      <div className="n-container grid gap-12 py-16 lg:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm">
          <N0roWordmark />
          <p className="mt-5 text-[13.5px] leading-relaxed text-[var(--fg-3)]">
            Company intelligence with the evidence attached. Official registries and public sources, with the source, date and status on every fact.
          </p>
          <p className="n-mono mt-6 text-[11px] text-[var(--fg-4)]">$0 today · 2-day trial · card required · then monthly unless canceled</p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="n-eyebrow">{col.title}</p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href + l.label}>
                    <Link href={l.href} className="text-[13.5px] text-[var(--fg-2)] transition-colors hover:text-[var(--fg-1)]">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-[var(--line-1)]">
        <div className="n-container flex flex-wrap items-center justify-between gap-3 py-6 text-[12px] text-[var(--fg-4)]">
          <span>© {new Date().getFullYear()} N0RO. All rights reserved.</span>
          <span className="n-mono">n0ro.com</span>
        </div>
      </div>
    </footer>
  );
}
