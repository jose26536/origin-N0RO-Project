"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import { ndCls } from "./ui";

type NavItem = {
  href: string;
  label: string;
  match: (pathname: string, tab: string | null) => boolean;
};

const NAV: NavItem[] = [
  { href: "/data", label: "Overview", match: (pathname) => pathname === "/data" },
  { href: "/data/leads?tab=ask", label: "Ask NORO", match: (_pathname, tab) => tab === "ask" },
  { href: "/data/leads?tab=companies", label: "Companies", match: (pathname, tab) => pathname === "/data/leads" && tab === "companies" },
  { href: "/data/leads", label: "Leads", match: (pathname, tab) => pathname === "/data/leads" && tab !== "ask" && tab !== "companies" },
  { href: "/data/intelligence", label: "Intelligence", match: (pathname, tab) => pathname.startsWith("/data/intelligence") && tab !== "signals" && tab !== "watchlists" },
  { href: "/data/intelligence?tab=signals", label: "Signals", match: (pathname, tab) => pathname.startsWith("/data/intelligence") && tab === "signals" },
  { href: "/data/intelligence?tab=watchlists", label: "Watchlists", match: (pathname, tab) => pathname.startsWith("/data/intelligence") && tab === "watchlists" },
  { href: "/data/api?tab=explorer", label: "API Playground", match: (pathname, tab) => pathname.startsWith("/data/api") && tab === "explorer" },
  { href: "/data/api?tab=usage", label: "Usage", match: (pathname, tab) => pathname.startsWith("/data/api") && tab === "usage" },
  { href: "/data/sources", label: "Sources", match: (pathname) => pathname.startsWith("/data/sources") },
  { href: "/data/api?tab=billing", label: "Billing", match: (_pathname, tab) => tab === "billing" },
];

function active(href: string, pathname: string, tab: string | null) {
  const item = NAV.find((n) => n.href === href);
  if (!item) return false;
  return item.match(pathname, tab);
}

export function DataChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const [open, setOpen] = useState(false);

  return (
    <div className="nd-root flex min-h-dvh bg-[var(--noro-bg)] text-[var(--noro-text)]">
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-[var(--noro-border)] bg-[#08090e] lg:flex">
        <Link href="/data" className="flex h-[64px] items-center gap-2 px-5">
          <NoroWordmark size={28} />
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8b8a99]">Data</span>
        </Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-6" aria-label="Workspace">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={ndCls(
                "block rounded-lg px-3 py-2 text-[13px] font-medium text-[#9b98a8] hover:bg-white/[0.04] hover:text-white",
                active(item.href, pathname, tab) && "bg-white/[0.06] text-white",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/[0.06] px-5 py-4">
          <Link href="/data/api" className="text-[12px] font-semibold text-[#a855f7] hover:text-white">
            Get API key
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-[var(--noro-border)] bg-[var(--noro-bg)]/90 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                className="rounded-lg border border-white/10 p-2 text-white"
                aria-label={open ? "Close navigation" : "Open navigation"}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <NoroWordmark size={24} />
            </div>
            <p className="hidden min-w-0 truncate text-[13px] text-[#9b98a8] lg:block">
              NORO Data · The world&apos;s companies, connected.
            </p>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-[#9b98a8]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                Network live
              </span>
              <Link
                href="/data/api"
                className="rounded-lg bg-[var(--noro-accent)] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[var(--noro-accent-hover)]"
              >
                Get API key
              </Link>
            </div>
          </div>
          {open ? (
            <nav className="grid grid-cols-2 gap-1 border-t border-white/[0.06] px-3 py-3 lg:hidden">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-md px-3 py-2 text-[13px] text-[#c4c2d0] hover:bg-white/[0.04]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-[var(--noro-border)] py-6 text-center text-[12px] text-[#6b7280]">
          NORO Data · One network. API, Leads, Intelligence.
        </footer>
      </div>
    </div>
  );
}
