"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NoroLogoMark, NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import {
  DOCS_PRODUCT,
  PRODUCT_ROUTE_MAP,
  SHARED_NAV,
  VERIFY_PRODUCT,
  productFromWorkspacePath,
} from "@/lib/noro-data/architecture";
import type { NoroProductId } from "@/lib/noro-data/types";
import { AskAiTrigger } from "./AskAiAssistant";
import { AiNativeBadge } from "./AiNativeBadge";
import { ndCls } from "./ui";
import { useNoroSessionOptional } from "./session";

const PRODUCTS: Array<NoroProductId | "verify"> = ["verify", "api", "intelligence", "leads"];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const product = productFromWorkspacePath(pathname);
  const session = useNoroSessionOptional();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const nav = product ? PRODUCT_ROUTE_MAP[product].nav : [];
  const productMeta = product
    ? PRODUCT_ROUTE_MAP[product]
    : pathname.startsWith("/data/docs")
      ? DOCS_PRODUCT
      : null;

  return (
    <div className="nd-root flex min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <aside
        className={ndCls(
          "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r bg-[#050609] transition-[width] duration-300 lg:flex",
          collapsed ? "w-20" : "w-[248px]",
        )}
        style={{ borderColor: "rgba(124,92,255,0.1)" }}
      >
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <Link href={session?.snap ? "/data" : "/"} className="flex min-w-0 items-center gap-2">
            {collapsed ? <NoroLogoMark size={28} /> : <NoroWordmark size={28} />}
          </Link>
          <button
            type="button"
            className="noro-btn noro-btn-ghost hidden px-2 lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>

        {!collapsed ? (
          <div className="px-4 pb-3">
            <AiNativeBadge size="sm" />
          </div>
        ) : null}

        <ProductSwitcher active={product} collapsed={collapsed} pathname={pathname} />

        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Product">
          {nav.map((item) => {
            const active = isActive(item.href, item.tab, pathname, tab);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={ndCls(
                  "block rounded-[10px] border-l-2 px-3 py-2.5 text-[13px] font-medium transition-colors duration-150",
                  active
                    ? "border-l-[#7C5CFF] bg-[rgba(124,92,255,0.14)] text-[#F8F9FB]"
                    : "border-l-transparent text-[#A8AABC] hover:bg-[rgba(124,92,255,0.06)] hover:text-white",
                  collapsed && "truncate px-2 text-center text-[11px]",
                )}
              >
                {collapsed ? item.label.slice(0, 1) : item.label}
              </Link>
            );
          })}
        </nav>

        <nav
          className="border-t px-3 py-3"
          style={{ borderColor: "rgba(124,92,255,0.1)" }}
          aria-label="Account"
        >
          <Link
            href={DOCS_PRODUCT.href}
            className={ndCls(
              "block rounded-[10px] px-3 py-2 text-[12px] hover:text-white",
              pathname.startsWith("/data/docs") ? "text-white" : "text-[#6E7281]",
            )}
          >
            {collapsed ? "D" : "Docs"}
          </Link>
          {SHARED_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-[10px] px-3 py-2 text-[12px] text-[#6E7281] hover:text-white"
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
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-40 border-b bg-[#0A0E1F]/92 backdrop-blur-xl"
          style={{ borderColor: "rgba(124,92,255,0.12)" }}
        >
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                className="rounded-[10px] border border-[rgba(124,92,255,0.2)] p-2 text-white"
                aria-label={open ? "Close navigation" : "Open navigation"}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <NoroWordmark size={24} />
            </div>
            <div className="hidden min-w-0 lg:flex lg:items-center lg:gap-3">
              <NoroLogoMark size={28} />
              <div>
                <p className="text-[15px] font-semibold tracking-tight text-[#F8F9FB]">
                  {productMeta?.name ?? "NORO"}
                </p>
                <p className="truncate text-[12px] text-[#A8AABC]">
                  {session?.snap ? session.snap.account.email : "Command center"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <AskAiTrigger />
              <AiNativeBadge size="sm" className="hidden md:inline-flex" />
              {session?.snap ? (
                <span className="hidden rounded-full border border-[rgba(124,92,255,0.2)] bg-[rgba(124,92,255,0.08)] px-3 py-1 text-[12px] text-[#D4D7E3] lg:inline">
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
              <ProductSwitcher active={product} collapsed={false} pathname={pathname} />
              <nav className="mt-3 grid grid-cols-2 gap-1">
                {nav.concat(SHARED_NAV).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-[10px] px-3 py-2 text-[13px] text-[#A8AABC] hover:bg-[rgba(124,92,255,0.08)]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          ) : null}
        </header>
        <div className="flex-1 bg-[var(--bg-primary)] p-4 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function ProductSwitcher({
  active,
  collapsed,
  pathname,
}: {
  active: NoroProductId | null;
  collapsed: boolean;
  pathname: string;
}) {
  const router = useRouter();
  const session = useNoroSessionOptional();
  return (
    <div
      className={ndCls(
        "mx-3 grid gap-1 rounded-xl border border-[rgba(124,92,255,0.14)] bg-[rgba(10,14,31,0.85)] p-1",
        collapsed ? "grid-cols-1" : "grid-cols-2",
      )}
    >
      {PRODUCTS.map((id) => {
        const href = id === "verify" ? VERIFY_PRODUCT.href : PRODUCT_ROUTE_MAP[id].href;
        const label =
          id === "verify"
            ? VERIFY_PRODUCT.shortName
            : PRODUCT_ROUTE_MAP[id].shortName;
        const isActiveProduct =
          id === "verify" ? pathname.startsWith("/verify") : active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id !== "verify" && session?.snap) {
                void session.post({ action: "set_product", product: id });
              }
              router.push(href);
            }}
            className={ndCls(
              "rounded-[10px] px-1 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors duration-150",
              isActiveProduct
                ? "bg-[#7C5CFF] text-white shadow-[0_0_16px_rgba(124,92,255,0.35)]"
                : "text-[#A8AABC] hover:text-white",
            )}
          >
            {collapsed ? label.slice(0, 1) : label}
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
