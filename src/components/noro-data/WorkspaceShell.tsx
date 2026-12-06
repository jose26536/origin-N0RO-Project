"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { BookOpen, ChevronRight, CodeXml, CreditCard, Gauge, LogOut, Menu, UserRound, X } from "lucide-react";
import { N0roWordmark, PRODUCT_GLYPH } from "@/components/n0ro/brand";
import {
  PLATFORM_NAV,
  PRODUCT_NAV,
  platformKeyFromPath,
  productKeyFromPath,
  type PlatformNavKey,
  type ProductNavEntry,
} from "@/lib/noro-data/product-nav";
import { AskAiTrigger } from "./AskAiAssistant";
import { useNoroSessionOptional } from "./session";
import { FEEDBACK_SLOT_ID } from "./FeedbackPrompt";

const PLATFORM_ICON: Record<PlatformNavKey, typeof CodeXml> = {
  api: CodeXml,
  docs: BookOpen,
  usage: Gauge,
  billing: CreditCard,
  account: UserRound,
};

function subActive(item: { href: string; tab?: string }, pathname: string, tab: string | null, hash: string) {
  const [path, query] = item.href.split("?");
  const [cleanPath, itemHash] = path.split("#");
  if (itemHash) return pathname === cleanPath && hash === `#${itemHash}`;
  if (query) {
    const t = new URLSearchParams(query).get("tab");
    return pathname === cleanPath && tab === t;
  }
  if (cleanPath === "/verify") return pathname === "/verify" && !hash;
  if (cleanPath === "/commerce") return pathname === "/commerce";
  if (item.tab) return pathname === cleanPath && (!tab || tab === item.tab);
  return pathname === cleanPath || pathname.startsWith(cleanPath + "/");
}

/** Workspace routes outside the product and platform nav, for the breadcrumb. */
const EXTRA_CRUMBS: Record<string, string> = {
  "/data/missions": "Mission Control",
  "/data/sources": "Sources",
  "/data/stores": "Stores",
  "/data/products": "Product database",
  "/data/outreach": "Test delivery",
};

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams?.get("tab") ?? null;
  const session = useNoroSessionOptional();
  const [open, setOpen] = useState(false);
  const [hash, setHash] = useState("");
  const product = productKeyFromPath(pathname);
  const platform = platformKeyFromPath(pathname, tab);
  const current: ProductNavEntry | null = product ? PRODUCT_NAV.find((p) => p.key === product)! : null;

  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  // Close the mobile drawer whenever the route changes (render-time state adjustment).
  const routeKey = `${pathname}?${tab ?? ""}`;
  const [lastRoute, setLastRoute] = useState(routeKey);
  if (lastRoute !== routeKey) {
    setLastRoute(routeKey);
    setOpen(false);
  }

  const extra = Object.entries(EXTRA_CRUMBS).find(([prefix]) => pathname.startsWith(prefix))?.[1];
  const crumb = current
    ? current.sub.find((s) => subActive(s, pathname, tab, hash))?.label ?? extra ?? current.sub[0]?.label
    : platform
      ? PLATFORM_NAV.find((p) => p.key === platform)?.label
      : extra ?? "Home";

  const nav = (
    <>
      <div className="n-rail__label">Products</div>
      <div className="n-rail__section !pt-0">
        {PRODUCT_NAV.map((p) => {
          const Icon = PRODUCT_GLYPH[p.key];
          const active = product === p.key;
          return (
            <div key={p.key}>
              <Link
                href={p.href}
                className="n-rail__item"
                data-active={active ? "true" : "false"}
                style={{ "--accent": p.accent } as CSSProperties}
              >
                <Icon strokeWidth={1.8} style={{ color: active ? p.accent : undefined }} />
                <span className="flex-1">{p.label}</span>
                {active ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.accent, boxShadow: `0 0 8px ${p.accent}` }} /> : null}
              </Link>
              {active ? (
                <div className="n-rail__sub">
                  {p.sub.map((s) => (
                    <Link
                      key={s.href}
                      href={s.href}
                      className="n-rail__subitem"
                      data-active={subActive(s, pathname, tab, hash) ? "true" : "false"}
                      onClick={() => setHash(s.href.includes("#") ? `#${s.href.split("#")[1]}` : "")}
                    >
                      {s.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="n-rail__label">Platform</div>
      <div className="n-rail__section !pt-0">
        {PLATFORM_NAV.map((p) => {
          const Icon = PLATFORM_ICON[p.key];
          return (
            <Link key={p.key} href={p.href} className="n-rail__item" data-active={platform === p.key ? "true" : "false"}>
              <Icon strokeWidth={1.8} />
              <span>{p.label}</span>
            </Link>
          );
        })}
      </div>
    </>
  );

  const account = session?.snap ? (
    <div className="flex items-center gap-2.5 rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-2.5">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-gradient-to-br from-[#7C5CFF] to-[#2E7FFF] text-[12px] font-semibold uppercase text-white">
        {session.snap.account.email.slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-[var(--fg-1)]">{session.snap.account.email}</span>
        <span className="block truncate text-[12px] text-[var(--fg-3)]">{session.snap.account.planLabel ?? session.snap.account.plan}</span>
      </span>
      <button
        type="button"
        className="grid h-7 w-7 place-items-center rounded-lg text-[var(--fg-3)] hover:bg-white/5 hover:text-[var(--fg-1)]"
        aria-label="Sign out"
        title="Sign out"
        onClick={() => void session.signOut()}
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </div>
  ) : (
    <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
      <p className="text-[13px] font-medium">Not signed in</p>
      <p className="mt-0.5 text-[12px] leading-snug text-[var(--fg-3)]">Sign in to load your lists, keys and usage.</p>
      <Link href={`/data?returnTo=${encodeURIComponent(pathname)}`} className="n-btn n-btn--secondary n-btn--sm mt-2.5 w-full">
        Sign in
      </Link>
    </div>
  );

  return (
    <div className="n-shell nd-root">
      <aside className="n-rail" aria-label="Workspace navigation">
        <div className="flex h-14 items-center px-4">
          <N0roWordmark href={session?.snap ? "/data" : "/"} size={24} />
        </div>
        <nav className="flex-1 overflow-y-auto pb-4">{nav}</nav>
        <div className="border-t border-[var(--line-1)] p-3">{account}</div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col border-r border-[var(--line-1)] bg-[var(--ink-0)]">
            <div className="flex h-14 items-center justify-between px-4">
              <N0roWordmark href="/" size={24} />
              <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-[var(--fg-2)]" aria-label="Close navigation" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto pb-4">{nav}</nav>
            <div className="border-t border-[var(--line-1)] p-3">{account}</div>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="n-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="grid h-8 w-8 flex-none place-items-center rounded-lg border border-[var(--line-2)] text-[var(--fg-1)] lg:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <Link href={session?.snap ? "/data" : "/"} className="hidden text-[var(--fg-3)] hover:text-[var(--fg-1)] sm:inline">
                Workspace
              </Link>
              <ChevronRight className="hidden h-3.5 w-3.5 text-[var(--fg-4)] sm:inline" />
              {current ? (
                <>
                  <Link href={current.href} className="font-medium" style={{ color: current.accent }}>
                    {current.label}
                  </Link>
                  <ChevronRight className="h-3.5 w-3.5 flex-none text-[var(--fg-4)]" />
                </>
              ) : null}
              <span className="truncate font-medium text-[var(--fg-1)]">{crumb}</span>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {/* FeedbackPrompt portals its on-demand trigger here, so it never floats over data. */}
            <div id={FEEDBACK_SLOT_ID} className="flex items-center" />
            <AskAiTrigger />
            {session?.snap ? null : (
              <Link href={`/data?returnTo=${encodeURIComponent(pathname)}`} className="n-btn n-btn--light n-btn--sm hidden sm:inline-flex">
                Sign in
              </Link>
            )}
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
