"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { NoroLogoMark, NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import {
  DOCS_PRODUCT,
  PRODUCT_ROUTE_MAP,
  SHARED_NAV,
  VERIFY_PRODUCT,
  productFromWorkspacePath,
} from "@/lib/noro-data/architecture";
import { PRODUCT_NAV } from "@/lib/noro-data/product-nav";
import type { NoroProductId } from "@/lib/noro-data/types";
import { AskAiTrigger } from "./AskAiAssistant";
import { AiNativeBadge } from "./AiNativeBadge";
import { ProductNavLinks } from "./ProductNavLinks";
import { ndCls } from "./ui";
import { useNoroSessionOptional } from "./session";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const product = productFromWorkspacePath(pathname);
  const session = useNoroSessionOptional();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const onDocs = pathname.startsWith("/data/docs");
  const nav = onDocs ? [] : product ? PRODUCT_ROUTE_MAP[product].nav : [];
  const productMeta = onDocs
    ? DOCS_PRODUCT
    : product
      ? PRODUCT_ROUTE_MAP[product]
      : pathname.startsWith("/verify")
        ? VERIFY_PRODUCT
        : null;
  const accent = productMeta?.accent ?? "#7C5CFF";

  return (
    <div className="nd-root noro-shell flex min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <aside
        className={ndCls(
          "noro-shell-aside sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r transition-[width] duration-300 lg:flex",
          collapsed ? "w-[84px]" : "w-[260px]",
        )}
      >
        <div className="flex h-[4.25rem] items-center justify-between gap-2 px-4">
          <Link href={session?.snap ? "/data" : "/"} className="flex min-w-0 items-center gap-2.5">
            {collapsed ? (
              <NoroLogoMark size={32} />
            ) : (
              <NoroWordmark size={30} className="[&>span:last-child]:text-[17px]" />
            )}
          </Link>
          <button
            type="button"
            className="noro-btn noro-btn-ghost hidden !min-h-8 px-2 text-[#A8AABC] lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>

        {!collapsed ? (
          <div className="px-4 pb-3">
            <AiNativeBadge size="sm" />
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6E7281]">
              Products
            </p>
          </div>
        ) : (
          <div className="flex justify-center pb-2">
            <NoroLogoMark size={22} />
          </div>
        )}

        <div className="px-3 pb-3">
          {collapsed ? (
            <ProductSwitcherCompact pathname={pathname} />
          ) : (
            <ProductNavLinks variant="rail" />
          )}
        </div>

        <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Workspace">
          {!collapsed && productMeta ? (
            <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>
              {productMeta.name} workspace
            </p>
          ) : null}
          {nav.map((item) => {
            const active = isActive(item.href, item.tab, pathname, tab);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={ndCls(
                  "block rounded-[12px] border-l-2 px-3 py-2.5 text-[13px] font-medium transition-all duration-150",
                  active
                    ? "bg-[rgba(124,92,255,0.12)] text-[#F8F9FB]"
                    : "border-l-transparent text-[#A8AABC] hover:bg-[rgba(255,255,255,0.03)] hover:text-white",
                  collapsed && "truncate px-2 text-center text-[11px]",
                )}
                style={active ? { borderLeftColor: accent } : undefined}
              >
                {collapsed ? item.label.slice(0, 1) : item.label}
              </Link>
            );
          })}
        </nav>

        <nav className="noro-shell-footer border-t px-3 py-3" aria-label="Account">
          {SHARED_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-[10px] px-3 py-2 text-[12px] text-[#6E7281] transition-colors hover:text-white"
            >
              {collapsed ? item.label.slice(0, 1) : item.label}
            </Link>
          ))}
          {session?.snap ? (
            <button
              type="button"
              className="mt-1 w-full rounded-[10px] px-3 py-2 text-left text-[12px] text-[#6E7281] hover:text-white"
              onClick={() => void session.signOut()}
            >
              {collapsed ? "Out" : "Sign out"}
            </button>
          ) : null}
          {!collapsed ? (
            <div className="mt-3 flex items-center gap-2 px-2">
              <NoroLogoMark size={20} />
              <span className="text-[11px] font-semibold tracking-[0.08em] text-[#6E7281]">NORO</span>
            </div>
          ) : null}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="noro-shell-topbar sticky top-0 z-40 border-b backdrop-blur-xl">
          <div className="flex h-[4.25rem] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                className="rounded-[12px] border border-[rgba(124,92,255,0.22)] p-2 text-white"
                aria-label={open ? "Close navigation" : "Open navigation"}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <NoroWordmark size={26} />
            </div>
            <div className="hidden min-w-0 lg:flex lg:items-center lg:gap-3.5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-2xl border"
                style={{
                  borderColor: `${accent}44`,
                  background: `linear-gradient(145deg, ${accent}22, rgba(10,14,31,0.9))`,
                  boxShadow: `0 0 24px ${accent}22`,
                }}
              >
                <NoroLogoMark size={28} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F8F9FB]">
                    NORO
                  </p>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: accent, background: `${accent}18`, border: `1px solid ${accent}40` }}
                  >
                    {productMeta?.name ?? "Platform"}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] font-medium text-[#D4D7E3]">
                  {productMeta?.title ?? "Command center"}
                </p>
                <p className="truncate text-[11px] text-[#6E7281]">
                  {session?.snap ? session.snap.account.email : "Sign in to load account state"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <AskAiTrigger />
              <AiNativeBadge size="sm" className="hidden md:inline-flex" />
              {session?.snap ? (
                <span className="hidden rounded-full border border-[rgba(124,92,255,0.22)] bg-[rgba(124,92,255,0.08)] px-3 py-1 text-[12px] text-[#D4D7E3] lg:inline">
                  {session.snap.account.creditBalance.toLocaleString()} credits
                </span>
              ) : (
                <Link href="/data" className="noro-btn noro-btn-ghost text-[12px]">
                  Sign in
                </Link>
              )}
            </div>
          </div>
          {open ? (
            <div className="border-t border-[rgba(124,92,255,0.1)] px-3 py-3 lg:hidden">
              <div className="mb-3 flex items-center gap-2 px-1">
                <NoroLogoMark size={24} />
                <span className="text-[14px] font-bold tracking-tight">NORO</span>
              </div>
              <ProductNavLinks variant="mobile" onNavigate={() => setOpen(false)} />
              <nav className="mt-3 grid grid-cols-2 gap-1 border-t border-[rgba(124,92,255,0.1)] pt-3">
                {nav.concat(SHARED_NAV).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-[12px] px-3 py-2 text-[13px] text-[#A8AABC] hover:bg-[rgba(124,92,255,0.08)]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          ) : null}
        </header>
        <div className="noro-shell-main flex-1 p-4 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function ProductSwitcherCompact({ pathname }: { pathname: string }) {
  const router = useRouter();
  const session = useNoroSessionOptional();
  return (
    <div className="grid grid-cols-1 gap-1">
      {PRODUCT_NAV.map((item) => {
        const active =
          item.key === "verify"
            ? pathname.startsWith("/verify")
            : item.key === "docs"
              ? pathname.startsWith("/data/docs")
              : pathname.startsWith(item.href);
        return (
          <button
            key={item.key}
            type="button"
            title={item.label}
            onClick={() => {
              if (item.key !== "verify" && item.key !== "docs" && session?.snap) {
                void session.post({ action: "set_product", product: item.key as NoroProductId });
              }
              router.push(item.href);
            }}
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border text-[11px] font-bold transition-all"
            style={
              {
                "--nav-accent": item.accent,
                borderColor: active ? `${item.accent}66` : "rgba(124,92,255,0.12)",
                background: active ? `${item.accent}22` : "transparent",
                color: active ? item.accent : "#A8AABC",
                boxShadow: active ? `0 0 16px ${item.accent}33` : "none",
              } as CSSProperties
            }
          >
            {item.label.slice(0, 1)}
          </button>
        );
      })}
    </div>
  );
}

function isActive(href: string, tab: string | undefined, pathname: string, current: string | null) {
  if (href === "/data/docs") return pathname.startsWith("/data/docs");
  if (href === "/data/sources") return pathname.startsWith("/data/sources");
  if (!tab || tab === "overview" || tab === "discover" || tab === "research") {
    return pathname === href.split("?")[0] && !current;
  }
  return pathname === href.split("?")[0] && current === tab;
}
